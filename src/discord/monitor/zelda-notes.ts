import type { MapSyncMessage } from 'zelda-notes-types/types';
import type { BotwLocationRegionName, BotwStableRegionName, BotwTowerRegionName, BotwVillageRegionName } from 'zelda-notes-types/utils';
import {
    getBotwLocationImage,
    getBotwLocationName,
    getBotwStableRegion,
    getBotwTowerRegion,
    getBotwVillageRegion,
} from 'zelda-notes-types/utils';
import ZeldaNotesApi from '../../api/zelda-notes.js';
import { Game, PresencePlatform } from '../../api/coral-types.js';
import { ExternalMonitorPresenceInterface, ZncDiscordPresence } from '../../common/presence.js';
import createDebug from '../../util/debug.js';
import EventSource from '../../util/eventsource.js';
import { EmbeddedLoop, LoopResult } from '../../util/loop.js';
import { getTitleIdFromEcUrl } from '../../util/misc.js';
import { DiscordPresenceContext } from '../types.js';
import { DiscordActivity } from '../util.js';

const debug = createDebug('nxapi:discord:zelda-notes');
const BOTW_TITLE_ID = '01007ef00011e000';
const TOTK_TITLE_ID = '0100f2c0115b6000';

export default class ZeldaNotesMonitor extends EmbeddedLoop {
    api: ZeldaNotesApi | null = null;
    stream: EventSource | null = null;
    location: BotwLocationRegionName | null = null;

    constructor(
        readonly discord_presence: ExternalMonitorPresenceInterface,
        config: null,
        readonly game?: Game
    ) {
        super();
    }

    async init() {
        const presence = this.discord_presence.znc_discord_presence;
        const title_id = this.game ? getTitleIdFromEcUrl(this.game.shopUri) : null;

        if (!(presence instanceof ZncDiscordPresence) ||
            presence.presence_user !== presence.user.data.nsoAccount.user.nsaId
        ) {
            debug('Not enabling Zelda Notes monitor - presence source is not the authenticated user');
            return LoopResult.STOP;
        }

        const current_presence = presence.discord.last_presence;
        if (!current_presence || !('platform' in current_presence) ||
            current_presence.platform !== PresencePlatform.OUNCE
        ) {
            debug('Not enabling Zelda Notes monitor - presence is not from Nintendo Switch 2');
            return LoopResult.STOP;
        }

        if (title_id !== BOTW_TITLE_ID && title_id !== TOTK_TITLE_ID) {
            debug('Not enabling Zelda Notes monitor - unsupported title %s', title_id);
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

        if (message.messageType === 'memory_play') {
            const presence = this.discord_presence.znc_discord_presence;
            if (presence instanceof ZncDiscordPresence) {
                void Promise.resolve(presence.notifications.onExternalMonitorNotification?.({
                    title: 'Zelda Notes',
                    body: 'New Voice Memory Unlocked! Listen to it on Zelda Notes',
                    icon_url: 'https://api.lp1.87abc152.srv.nintendo.net/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Flogo_en.b9ee032a.png&w=256&q=90'
                })).catch(err => debug('Unable to show Zelda Notes notification', err));
            }
        }

        if (message.messageType !== 'map_sync_player_info') return;
        this.setLocation(
            getBotwVillageRegion(message.playerPos) ??
            getBotwStableRegion(message.playerPos) ??
            getBotwTowerRegion(message.playerPos),
        );
    }

    private setLocation(location: BotwLocationRegionName | null) {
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
    if (context.platform !== PresencePlatform.OUNCE) return;

    const monitor = context.monitors?.find(m => m instanceof ZeldaNotesMonitor) as ZeldaNotesMonitor | undefined;
    if (!monitor?.location) {
        activity.details = 'Exploring Hyrule';
        return
    };

    const location_name = getBotwLocationName(monitor.location);
    activity.setLargeImage(
        getBotwLocationImage(monitor.location),
        location_name,
    );
    activity.setSmallImage(
        game.imageUri,
        game.name
    )
    activity.details = 'Exploring ' + location_name;
}
