import createDebug from '../util/debug.js';
import CoralApi, { CoralApiInterface, NintendoAccountUserCoral } from './coral.js';
import { getSetCookies } from 'undici';
import { BotwRsc, TotkRsc } from 'zelda-notes-types/rsc';
import type { TotkPlayReport, TotkSchemaStone, TotkProfile, TotkAmiibo, TotkProfileAchievementId, TotkProfileAchievementDetailResponse, TotkItemExchangeResponse, TotkVoiceMemoryData, BotwProfile, BotwCompleteGuide, MapSyncMessage } from 'zelda-notes-types/types';
import { getLatestDeployment } from 'zelda-notes-types/deployments';
import { createPorterSessionId } from 'zelda-notes-types/utils'
import EventSource from '../util/eventsource.js';

const debug = createDebug('nxapi:api:zelda-notes');

export const ZELDA_NOTES_WEBSERVICE_ID = 5935781783175168
export const ZELDA_NOTES_WEBSERVICE_URL = 'https://api.lp1.87abc152.srv.nintendo.net';
const LATEST_DEPLOYMENT = {
    ...getLatestDeployment(),
    deploymentId: '783666f6880ab3979bdc7b15f8ad24f544e472e5',
};

export default class ZeldaNotesApi {
    onTokenExpired: (() => Promise<string | void>) | null = null;
    /** @internal */
    _renewToken: Promise<void> | null = null;

    a5_token: string | null = null;

    protected constructor(
        a5_token: string | null = null,
    ) {
        this.a5_token = a5_token;
    }

    async fetch<T = unknown>(
        url: string, method = 'GET', body?: unknown, headers?: object
    ): Promise<T> {
        const response = await fetch(ZELDA_NOTES_WEBSERVICE_URL + url, {
            method,
            headers: Object.assign({
                // TODO: android
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
            }, headers)
        });
        return response.json() as Promise<T>;
    }

    async fetchRSC(
        url: string,
        method?: string,
        body?: unknown,
        headers?: object,
        responseType?: 'text',
        /** @internal */ _attempt?: number,
    ): Promise<string>;

    async fetchRSC(
        url: string,
        method: string,
        body: unknown,
        headers: object | undefined,
        responseType: 'binary',
        /** @internal */ _attempt?: number,
    ): Promise<ArrayBuffer>;

    async fetchRSC(
        url: string,
        method = 'GET',
        body?: unknown,
        headers?: object,
        responseType: 'text' | 'binary' = 'text',
        /** @internal */ _attempt = 0,
    ): Promise<string | ArrayBuffer> {
        if (this._renewToken) await this._renewToken;

        const request_token = this.a5_token;
        if (!request_token) throw new Error('[zelda-notes] Missing a5 token');

        const response = await fetch(ZELDA_NOTES_WEBSERVICE_URL + url, {
            method,
            headers: Object.assign({
                // TODO: Android
                'User-Agent':
                    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ' +
                    'AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
                'x-deployment-id': LATEST_DEPLOYMENT.deploymentId,
            }, headers, {
                'Cookie': `a5_token=${request_token}; lang=en-GB;`,
            }),
            body: body === undefined ? undefined : JSON.stringify(body),
        });

        const responseBuffer = await response.arrayBuffer();
        const responseText = new TextDecoder().decode(responseBuffer);

        if (responseText.includes('FetchGameWebTokenAndReload')) {
            debug('Token has expired');

            if (_attempt) throw new Error('[zelda-notes] Token remained expired after renewal');

            if (request_token === this.a5_token) {
                if (!this.onTokenExpired) {
                    throw new Error('[zelda-notes] Token expired and no renewal handler is configured');
                }

                const renew = this.onTokenExpired;
                this._renewToken = this._renewToken ?? (async () => {
                    const new_token = await renew();
                    if (new_token) this.a5_token = new_token;

                    if (!this.a5_token || this.a5_token === request_token) {
                        throw new Error('[zelda-notes] Token renewal handler did not provide a fresh token');
                    }
                })().finally(() => {
                    this._renewToken = null;
                });

                await this._renewToken;
            }

            return this.fetchRSC(url, method, body, headers, responseType as 'binary', _attempt + 1);
        }

        return responseType === 'binary'
            ? responseBuffer
            : responseText;
    }

    /** * */
    static async getA5Token(GWT: string): Promise<string> {
        const url = ZELDA_NOTES_WEBSERVICE_URL + '/auth';
        const opts = {
            method: 'GET',
            headers: {
                // TODO Android
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
                'X-GameWebToken': GWT,
            }
        };

        debug('zelda auth request', {url, method: opts.method});

        const response = await fetch(url, opts);

        if (!response.ok) {
            const respText = await response.text().catch(() => '<unreadable response>');
            debug('zelda auth response error', { status: response.status, body: respText });
            throw new Error(`[zelda-notes] auth failed with status ${response.status}: ${respText}`);
        }

        const a5_token = getSetCookies(response.headers).find(cookie => cookie.name === 'a5_token')?.value;

        if (!a5_token) {
            throw new Error('[zelda-notes] auth response did not include a5_token cookie');
        }

        debug('received a5_token');
        return a5_token;
    }

    /** / -> /totk/profile */
    // TODO: Add next router state tree
    async getTotkProfileData(): Promise<TotkProfile> {
        // const route = LATEST_DEPLOYMENT.routes.getTotkPlayReport;
        // const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {

        const data = await this.fetchRSC('/totk/profile', 'GET', undefined, {
            'rsc': 1,
            // 'next-router-state-tree': route.stateTree(),
        });

        return TotkRsc.decodeProfile(data);
    }

    /** / -> /totk/profile/achievement/{achievementId} */
    async getTotkAchievementData(achievementId: TotkProfileAchievementId): Promise<TotkProfileAchievementDetailResponse> {
        const route = LATEST_DEPLOYMENT.routes.getTotkAchievementDetail;
        const data = await this.fetchRSC(route.buildUrl({ achievementId }), 'GET', undefined, {
            'next-router-state-tree': route.stateTree({ achievementId }),
            'rsc': 1
        });

        return TotkRsc.decodeProfileAchievementDetail(data);
    }

    /** / -> /totk/amiibo */
    async getTotkAmiiboData(): Promise<TotkAmiibo[]> {
        const route = LATEST_DEPLOYMENT.routes.getTotkAmiibo;
        const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {
            'next-router-state-tree': route.stateTree(),
            'rsc': 1
        });

        return TotkRsc.decodeAmiiboResponse(data).data;
    }

    /** / -> /totk/amiibo/ -> /totk/amiibo/{id}/zoom -> tap-to-refresh */
    async getSpecificTotkAmiiboData(amiiboId: string): Promise<TotkAmiibo> {
        // This API doesn't use RSC, it actually uses a Server Action Response (SAR) but,
        // the response is still encoded in the same way as the RSC responses so we can reuse the same decoder
        const action = LATEST_DEPLOYMENT.actions.getTotkAmiiboDetail;
        const data = await this.fetchRSC(action.buildUrl({ id: amiiboId }), 'POST',
            ["1", amiiboId],
            {
                'next-action': action.action,
                'next-router-state-tree': action.stateTree({ id: amiiboId }),
            }
        );

        return TotkRsc.decodeSpecificAmiibo(data).data;
    }

    /** / -> /totk/play-report */
    async getTotkPlayReport(): Promise<TotkPlayReport> {
        const route = LATEST_DEPLOYMENT.routes.getTotkPlayReport;
        const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {
            'next-router-state-tree': route.stateTree(),
            'rsc': 1
        });

        return TotkRsc.decodePlayReport(data);
    }

    /** / -> /totk/schema-stones/my */
    async getTotkSchemaStones(): Promise<TotkSchemaStone[]> {
        const route = LATEST_DEPLOYMENT.routes.getTotkSchemaStones;
        const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {
            'next-router-state-tree': route.stateTree(),
            'rsc': 1
        });

        return TotkRsc.decodeSchemaStones(data).data;
    }

    /** / -> /totk/schema-stones/my -> /totk/schema-stones/my/{schemaStoneId} */
    async getTotkSchemaStoneShareImage(schemaStoneId: string, lang: string = 'en-GB'): Promise<string> {
        return `${ZELDA_NOTES_WEBSERVICE_URL}/totk/schema-stones/${schemaStoneId}/shareImage.webp?lang=${lang}`;
    }

    /** / -> /totk/schema-stones/my -> /totk/schema-stones/my/{schemaStoneId} -> tap-send-console */
    async sendTotkSchemaStoneToConsole(schemaStoneId: string) {
        const action = LATEST_DEPLOYMENT.actions.sendTotkSchemaStoneToConsole;
        await this.fetchRSC(action.buildUrl({ schemaStoneId }), 'POST',
            [[schemaStoneId]],
            {
                'next-action': action.action,
                'next-router-state-tree': action.stateTree({ schemaStoneId }),
            }
        )
    }

    /** / -> /totk/schema-stones/my -> tap-favourite */
    async toggleTotkSchemaStoneFavorite(schemaStoneId: string, isFavorite: boolean): Promise<TotkSchemaStone[]> {
        const action = LATEST_DEPLOYMENT.actions.favouriteTotkSchemaStone;
        const data = await this.fetchRSC(action.buildUrl(), 'POST',
            [
                {
                    schemaStoneIds: [
                        schemaStoneId
                    ],
                    isFavorite
                }
            ],
            {
                'next-action': action.action,
                'next-router-state-tree': action.stateTree({ schemaStoneId }),
            }
        )

        return TotkRsc.decodeSchemaStones(data).data;
    }

    /** / -> /totk/item-exchange/boxes/my */
    async getTotkItemExchangeBoxes(): Promise<TotkItemExchangeResponse> {
        const route = LATEST_DEPLOYMENT.routes.getTotkItemExchangeBoxes;
        const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {
            'next-router-state-tree': route.stateTree(),
            'rsc': 1
        });

        return TotkRsc.decodeItemBox(data);
    }

    /** / -> /totk/voice-memories */
    async getTotkVoiceMemories(): Promise<TotkVoiceMemoryData> {
        const route = LATEST_DEPLOYMENT.routes.getTotkVoiceMemories;
        const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {
            'next-router-state-tree': route.stateTree(),
            'rsc': 1
        });

        return TotkRsc.decodeVoiceMemories(data);
    }

    /** / -> /totk/voice-memories -> tap-on-memory */
    async getTotkVoiceMemoryAudioUrl(memoryId: string, lang: 'en' | 'fr-FR' | 'fr-CA' | 'es-ES' | 'es-MX' | 'de' | 'it' | 'ru' | 'ja' = 'en'): Promise<string> {
        return `${ZELDA_NOTES_WEBSERVICE_URL}/static/v1/voice-memory/voice/totk/${lang}/${memoryId}.aac`;
    }

    /** / -> /totk/voice-memories -> tap-on-memory */
    async getTotkVoiceMemoryImageUrl(memoryId: string, type: 'thumbnail' | 'player'): Promise<string> {
        return `${ZELDA_NOTES_WEBSERVICE_URL}/static/v1/voice-memory/${type}/totk/${memoryId}_${type === 'thumbnail' ? 'thumbnail': 'jacket'}.webp`;
    }

    /** / -> /botw/profile */
    async getBotwProfileData(): Promise<BotwProfile> {
        const route = LATEST_DEPLOYMENT.routes.getBotwProfile;
        const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {
            'next-router-state-tree': route.stateTree(),
            'rsc': 1
        });

        return BotwRsc.decodeProfile(data);
    }

    /** / -> /{game}/complete-guide
     * @param porterSessionId The session ID subscribed to in `/continuous-connection/sse`
     * @returns Object with:
     *  - `isSuccess` - true if the session was created
    */
    async createPorterSession(porterSessionId: string, gameId: '0' | '1' | '2'): Promise<{ isSuccess: boolean }> {
        const action = LATEST_DEPLOYMENT.actions.createPorterSession;
        const data = await this.fetchRSC(
            action.buildUrl(gameId),
            'POST',
            [gameId, porterSessionId, "complete-guide"],
            {
                'next-router-state-tree': action.stateTree(gameId),
                'next-action': action.action
            }
        )
        debug('create', data)
        return BotwRsc.decodeBotwPorterSession(data)
    }

    /** / -> /{game}/complete-guide
     * @param messageRequestId The ID of a `/continuous-connection/sse` message that requires acknowledgement
    */
    async acknowledgePorterSession(messageRequestId: string, gameId: '0' | '1' | '2'): Promise<{ isSuccess: boolean }> {
        const action = LATEST_DEPLOYMENT.actions.acknowledgePorterSession;
        const data = await this.fetchRSC(
            action.buildUrl(gameId),
            'POST',
            [messageRequestId],
            {
                'next-router-state-tree': action.stateTree(gameId),
                'next-action': action.action
            }
        )

        return BotwRsc.decodeBotwPorterSession(data)
    }

    /** / -> /{game}/complete-guide */
    async endPorterSession(gameId: '0' | '1' | '2', porterSessionId: string, gameSessionId: string): Promise<{ isSuccess: boolean }> {
        const action = LATEST_DEPLOYMENT.actions.endPorterSession;
        const data = await this.fetchRSC(
            action.buildUrl(gameId),
            'POST',
            [gameId, porterSessionId, gameId],
            {
                'next-router-state-tree': action.stateTree(gameId),
                'next-action': action.action
            }
        )

        return BotwRsc.decodeBotwPorterSession(data)
    }

    /** / -> /botw/complete-guide */
    async getBotwCompleteGuide(): Promise<BotwCompleteGuide> {
        const route = LATEST_DEPLOYMENT.routes.getBotwCompleteGuide;
        const data = await this.fetchRSC(
            route.buildUrl(),
            'GET',
            undefined,
            {
                'next-router-state-tree': route.stateTree(),
                'rsc': 1
            },
            'binary'
        )

        debug(data)
        return BotwRsc.decodeCompleteGuide(data)
    }


    /**
     * /continuous-connection/sse
     * @param gameId ID of the game whose map data should be streamed (`0`, BOTW).
     * @returns The active map sync event stream, and the porterSessionId for the stream
     */
    createMapSyncEventSource(gameId: '0' | '1' | '2') {
        const porterSessionId = createPorterSessionId();
        let gameSessionId: string;

        const url = `${ZELDA_NOTES_WEBSERVICE_URL}/continuous-connection/sse?`
            + new URLSearchParams({ gameId: gameId.toString(), porterSessionId }).toString();

        const stream = new EventSource(url, {
            headers: () => ({
                'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            }),
            // TODO: android
            useragent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
        });

        let operation = Promise.resolve();

        stream.addEventListener('open', () => {
            operation = operation.then(async () => {
                const result = await this.createPorterSession(porterSessionId, gameId);
                if (!result.isSuccess) throw new Error('[zelda-notes] Unable to create porter session');
            }).catch(err => {
                debug('Error creating porter session %s', porterSessionId, err);
            });
        });

        stream.addEventListener('message', event => {
            let message: MapSyncMessage;

            try {
                message = JSON.parse(event.data) as MapSyncMessage;
            } catch (err) {
                debug('Unable to parse map sync message', err);
                return;
            }

            if (message.messageType === 'open' || !message.needsAck) return;
            gameSessionId = message.gameSessionId;

            operation = operation.then(async () => {
                const result = await this.acknowledgePorterSession(message.messageRequestId, message.gameId);
                if (!result.isSuccess) throw new Error('[zelda-notes] Unable to acknowledge map sync message');
            }).catch(err => {
                debug('Error acknowledging map sync message %s', message.messageRequestId, err);
            });
        });

        stream.addEventListener('close', event => {
            operation = operation.then(async () => {
                const result = await this.endPorterSession(gameId, porterSessionId, gameSessionId)
                if (!result.isSuccess) throw new Error('[zelda-notes] Unable to end the porter session')
            }).catch(err => {
                debug('Error creating porter session %s', porterSessionId, err);
            })
        });

        return {
            stream,
            porterSessionId
        }
    }

    static async loginWithCoral(coral: CoralApiInterface, user: NintendoAccountUserCoral) {
        const webServiceToken = await coral.getWebServiceToken(ZELDA_NOTES_WEBSERVICE_ID);
        return this.loginWithWebServiceToken(webServiceToken.accessToken, user);
    }

    static async loginWithWebServiceToken(
        webserviceToken: string,
        user: NintendoAccountUserCoral
    ) {
        const a5_token = await this.getA5Token(webserviceToken);
        debug('logged in to Zelda Notes with Nintendo Account user %s (id: %s)', user.nickname, user.id);
        return {
            a5_token,
        }
    }

    static async createWithCoral(coral: CoralApi, user: NintendoAccountUserCoral) {
        const data = await this.loginWithCoral(coral, user);
        debug('creating Zelda Notes API instance');
        const zeldaNotesAPI = this.createWithSavedToken(data.a5_token);
        zeldaNotesAPI.onTokenExpired = async () => (await this.loginWithCoral(coral, user)).a5_token;
        return {zeldaNotesAPI};
    }

    static createWithSavedToken(a5_token: string) {
        return new this(a5_token);
    }
}
