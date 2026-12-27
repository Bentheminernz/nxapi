import { GameId, type MapSyncMessage, type TotkMapSyncPlayerInfoMessage, type TotkPlayerLayer } from 'zelda-notes-types/types';
import type { BotwLocationRegionName, OotLocationId, TotkLocationRegionName } from 'zelda-notes-types/utils';
import {
    getBotwLocationImage,
    getBotwLocationName,
    getBotwStableRegion,
    getBotwTowerRegion,
    getBotwVillageRegion,
    getOotLocation,
    getOotLocationImage,
    getOotLocationName,
    getTotkAbandonedMineRegion,
    getTotkLocationImage,
    getTotkLocationName,
    getTotkPlayerLevel,
    getTotkSkyArchipelagoRegion,
    getTotkStableRegion,
    getTotkTowerRegion,
    getTotkVillageRegion,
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
import CoralApi from '../../api/coral.js';

const debug = createDebug('nxapi:discord:zelda-notes');
const BOTW_TITLE_ID = '01007ef00011e000';
const TOTK_TITLE_ID = '0100f2c0115b6000';
const OOT_TITLE_ID = '0400486024dec000';

type ZeldaNotesLocation =
    |  {game: 'botw'; region: BotwLocationRegionName | null; coords: [number, number, number] }
    | { game: 'totk'; region: TotkLocationRegionName | null; coords: [number, number, number]; layer?: TotkPlayerLayer}
    | { game: 'oot'; region: OotLocationId | null; stageId: string; zoneId: string; isChild?: boolean };

export interface ZeldaNotesMonitorConfig {
    enable_notifications: boolean;
}

export default class ZeldaNotesMonitor extends EmbeddedLoop {
    api: ZeldaNotesApi | null = null;
    stream: EventSource | null = null;
    location: ZeldaNotesLocation | null = null;
    game_type: ZeldaNotesLocation['game'] | null = null;
    discovered_memories: number[] = [];

    constructor(
        readonly discord_presence: ExternalMonitorPresenceInterface,
        protected config: ZeldaNotesMonitorConfig | null,
        readonly game?: Game
    ) {
        super();
    }

    onUpdateConfig(config: ZeldaNotesMonitorConfig | null) {
        if (!!config !== !!this.config) return false;

        this.config = config;
        return true;
    }

    async init() {
        if (!this.config) {
            debug('Not enabling Zelda Notes monitor - not configured');
            return LoopResult.STOP;
        }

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

        if (title_id !== BOTW_TITLE_ID && title_id !== TOTK_TITLE_ID && title_id !== OOT_TITLE_ID) {
            debug('Not enabling Zelda Notes monitor - unsupported title %s', title_id);
            return LoopResult.STOP;
        }

        this.game_type = title_id === BOTW_TITLE_ID ? 'botw' : title_id === TOTK_TITLE_ID ? 'totk' : 'oot';

        if (!(presence.user.nso instanceof CoralApi)) {
            throw new Error("API proxy isn't supported")
        }

        const { zeldaNotesAPI } = await ZeldaNotesApi.createWithCoral(presence.user.nso, presence.user.data.user);
        const { stream } = zeldaNotesAPI.createMapSyncEventSource(
            title_id === BOTW_TITLE_ID ? GameId.botw : title_id === TOTK_TITLE_ID ? GameId.totk : GameId.oot
        )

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
                if (this.config?.enable_notifications &&
                    !this.discovered_memories.includes(message.memoryId)
                ) {
                    void Promise.resolve(presence.notifications.onExternalMonitorNotification?.({
                        title: 'Zelda Notes',
                        body: 'Voice Memory Located! Listen to it on Zelda Notes.',
                        icon_url: 'https://api.lp1.87abc152.srv.nintendo.net/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Flogo_en.b9ee032a.png&w=256&q=90'
                    })).catch(err => debug('Unable to show Zelda Notes notification', err));

                    this.discovered_memories.push(message.memoryId);
                }
            }
        }

        if (message.messageType !== 'map_sync_player_info') return;
        if (this.game_type === 'totk' && message.gameId === GameId.totk) {
            const region = getTotkVillageRegion(message.playerPos) ??
                getTotkStableRegion(message.playerPos) ??
                getTotkTowerRegion(message.playerPos) ??
                getTotkAbandonedMineRegion(message.playerPos) ??
                getTotkSkyArchipelagoRegion(message.playerPos);

            this.setLocation({game: 'totk', region, coords: message.playerPos, layer: message.playerLayer });
        } else if (this.game_type === 'botw' && message.gameId === GameId.botw) {
            const region = getBotwVillageRegion(message.playerPos) ??
                getBotwStableRegion(message.playerPos) ??
                getBotwTowerRegion(message.playerPos);
            this.setLocation({game: 'botw', region, coords: message.playerPos});
        } else if (this.game_type === 'oot' && message.gameId === GameId.oot) {
            const region = getOotLocation(message.stageId, message.zoneId)?.locationId ?? null;

            this.setLocation({ game: 'oot', region, stageId: message.stageId, zoneId: message.zoneId, isChild: message.isChild });
        }
    }

    private setLocation(location: ZeldaNotesLocation | null) {
        const level = location?.game === 'totk'
            ? location.layer ?? getTotkPlayerLevel(location.coords)
            : null;
        const previous_level = this.location?.game === 'totk'
            ? this.location.layer ?? getTotkPlayerLevel(this.location.coords)
            : null;
        if (location?.game === this.location?.game &&
            location?.region === this.location?.region &&
            level === previous_level
        ) return;

        debug('Zelda Notes location changed from %s to %s', this.location?.region, location?.region);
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

    const monitor = context.monitors?.find(m => m instanceof ZeldaNotesMonitor) as
        | ZeldaNotesMonitor
        | undefined;

    if (!monitor?.location) {
        activity.details = 'Exploring Hyrule';
        return;
    }

    const location = monitor.location;
    const location_name = location.region
        ? location.game === 'oot'
            ? getOotLocationName(location.region)
            : location.game === 'totk'
              ? getTotkLocationName(location.region)
              : getBotwLocationName(location.region)
        : location.game === 'totk'
          ? `the ${getTotkPlayerLevel(location.coords)}`
          : 'Hyrule';

    if (location.region) {
        activity.setLargeImage(
            location.game === 'oot'
                ? getOotLocationImage(location.region)
                : location.game === 'totk'
                  ? getTotkLocationImage(location.region)
                  : getBotwLocationImage(location.region),
            location_name,
        );
        activity.setSmallImage(game.imageUri, game.name);
    }

    activity.details = 'Exploring ' + location_name;

    if (location.game === 'oot' && location.isChild !== null) {
        activity.details += ` as ${location.isChild ? 'Child Link' : 'Adult Link'}`;
    }
}
