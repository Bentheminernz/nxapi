import type { MapSyncMessage } from 'zelda-notes-types/types';
import { BotwVillageRegionName, getBotwVillageRegion } from 'zelda-notes-types/utils';
import ZeldaNotesApi from '../../api/zelda-notes.js';
import { Game } from '../../api/coral-types.js';
import { ExternalMonitorPresenceInterface, ZncDiscordPresence } from '../../common/presence.js';
import createDebug from '../../util/debug.js';
import EventSource from '../../util/eventsource.js';
import { EmbeddedLoop, LoopResult } from '../../util/loop.js';
import { DiscordPresenceContext } from '../types.js';
import { DiscordActivity } from '../util.js';

const debug = createDebug('nxapi:discord:zelda-notes');

const location_labels = {
    ritoVillage: 'Rito Village',
    gerudoTown: 'Gerudo Town',
    korokForest: 'Korok Forest',
    goronCity: 'Goron City',
    kakarikoVillage: 'Kakariko Village',
    lurelinVillage: 'Lurelin Village',
    tarreyTown: 'Tarrey Town',
    zorasDomain: "Zora's Domain",
    hatenoVillage: 'Hateno Village',
} satisfies Record<BotwVillageRegionName, string>;

export default class ZeldaNotesMonitor extends EmbeddedLoop {
    api: ZeldaNotesApi | null = null;
    stream: EventSource | null = null;
    location: BotwVillageRegionName | null = null;

    constructor(
        readonly discord_presence: ExternalMonitorPresenceInterface,
        config: null,
    ) {
        super();
    }

    async init() {
        const presence = this.discord_presence.znc_discord_presence;

        if (!(presence instanceof ZncDiscordPresence) ||
            presence.presence_user !== presence.user.data.nsoAccount.user.nsaId
        ) {
            debug('Not enabling Zelda Notes monitor - presence source is not the authenticated user');
            return LoopResult.STOP;
        }

        const {zeldaNotesAPI} = await ZeldaNotesApi.createWithCoral(presence.user.nso, presence.user.data.user);
        const {stream} = zeldaNotesAPI.createMapSyncEventSource(0);

        this.api = zeldaNotesAPI;
        this.stream = stream;

        stream.addEventListener('message', event => this.handleMessage(event));
        stream.addEventListener('error', event => {
            debug('Zelda Notes event stream error', event.error);
            this.setLocation(null);
        });

        debug('Started Zelda Notes monitor');
    }

    update() {}

    disable() {
        this.closeStream();
        super.disable();
    }

    onStop() {
        this.closeStream();
    }

    private handleMessage(event: MessageEvent<string>) {
        let message: MapSyncMessage;

        try {
            message = JSON.parse(event.data) as MapSyncMessage;
        } catch (err) {
            debug('Unable to parse Zelda Notes map sync message', err);
            return;
        }

        if (message.messageType !== 'map_sync_player_info') return;
        this.setLocation(getBotwVillageRegion(message.playerPos));
    }

    private setLocation(location: BotwVillageRegionName | null) {
        if (location === this.location) return;

        debug('Zelda Notes location changed from %s to %s', this.location, location);
        this.location = location;
        this.discord_presence.refreshPresence();
    }

    private closeStream() {
        this.stream?.close();
        this.stream = null;
        this.api = null;
    }
}

export function callback(activity: DiscordActivity, game: Game, context?: DiscordPresenceContext) {
    const presence = context?.znc_discord_presence;
    if (!(presence instanceof ZncDiscordPresence)) return;
    if (context?.nsaid !== presence.user.data.nsoAccount.user.nsaId) return;

    const monitor = context.monitors?.find(m => m instanceof ZeldaNotesMonitor) as ZeldaNotesMonitor | undefined;
    if (!monitor?.location) {
        activity.details = 'Exploring Hyrule';
        return
    };

    activity.details = 'Exploring ' + location_labels[monitor.location];
}
