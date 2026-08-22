import createDebug from '../util/debug.js';
import { CoralApiInterface, NintendoAccountUserCoral } from './coral.js';
import { getSetCookies } from 'undici';
import { BotwRsc, TotkRsc } from 'zelda-notes-types/rsc';
import type { TotkProfile, TotkAmiibo, TotkProfileAchievementId, TotkProfileAchievementDetailResponse, TotkItemExchangeResponse, TotkVoiceMemoryData, BotwProfile, BotwCompleteGuide } from 'zelda-notes-types/types';
import { getLatestDeployment } from 'zelda-notes-types/deployments';
import { TotkPlayReport } from '../../../zelda-notes/zelda-notes-types/dist/types/TotkPlayReport.js';
import { TotkSchemaStone } from '../../../zelda-notes/zelda-notes-types/dist/types/TotkSchemaStones.js';

const debug = createDebug('nxapi:api:zelda-notes');

export const ZELDA_NOTES_WEBSERVICE_ID = 5935781783175168
export const ZELDA_NOTES_WEBSERVICE_URL = 'https://api.lp1.87abc152.srv.nintendo.net';
const LATEST_DEPLOYMENT = getLatestDeployment();

const TOKEN_EXPIRES_IN = 24 * 60 * 60 * 1000 // 24 hrs

export default class ZeldaNotesApi {
    onTokenExpired: (() => Promise<string | void>) | null = null;

    // /** @internal */
    // protected _token_expired = false;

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
        responseType?: 'text'
    ): Promise<string>;

    async fetchRSC(
        url: string,
        method: string,
        body: unknown,
        headers: object | undefined,
        responseType: 'binary'
    ): Promise<ArrayBuffer>;

    async fetchRSC(
        url: string,
        method = 'GET',
        body?: unknown,
        headers?: object,
        responseType: 'text' | 'binary' = 'text'
    ): Promise<string | ArrayBuffer> {
        const response = await fetch(ZELDA_NOTES_WEBSERVICE_URL + url, {
            method,
            headers: Object.assign({
                'User-Agent':
                    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ' +
                    'AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
                'x-deployment-id': LATEST_DEPLOYMENT.deploymentId,
            }, headers),
            body: body === undefined ? undefined : JSON.stringify(body),
        });

        const responseBuffer = await response.arrayBuffer();
        const responseText = new TextDecoder().decode(responseBuffer);

        if (responseText.includes('FetchGameWebTokenAndReload')) {
            debug('Token has expired');

            if (this.onTokenExpired) {
                const newToken = await this.onTokenExpired();

                if (newToken) {
                    this.a5_token = newToken;
                    return this.fetchRSC(
                        url,
                        method,
                        body,
                        headers,
                        responseType as 'binary'
                    );
                }
            }
        }

        return responseType === 'binary'
            ? responseBuffer
            : responseText;
    }

    /** * */
    async getA5Token(GWT: string): Promise<string> {
        const url = ZELDA_NOTES_WEBSERVICE_URL + '/auth';
        const opts = {
            method: 'GET',
            headers: {
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
                'X-GameWebToken': GWT,
            }
        };

        debug('zelda auth request', { url, method: opts.method, headers: opts.headers });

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

        debug('a5_token %s', a5_token);
        return a5_token;
    }

    /** / -> /totk/profile */
    // TODO: Add next router state tree
    async getTotkProfileData(): Promise<TotkProfile> {
        // const route = LATEST_DEPLOYMENT.routes.getTotkPlayReport;
        // const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {

        const data = await this.fetchRSC('/totk/profile', 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'rsc': 1,
            // 'next-router-state-tree': route.stateTree(),
        });

        return TotkRsc.decodeProfile(data);
    }

    /** / -> /totk/profile/achievement/{achievementId} */
    async getTotkAchievementData(achievementId: TotkProfileAchievementId): Promise<TotkProfileAchievementDetailResponse> {
        const route = LATEST_DEPLOYMENT.routes.getTotkAchievementDetail;
        const data = await this.fetchRSC(route.buildUrl({ achievementId }), 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'next-router-state-tree': route.stateTree({ achievementId }),
            'rsc': 1
        });

        return TotkRsc.decodeProfileAchievementDetail(data);
    }

    /** / -> /totk/amiibo */
    async getTotkAmiiboData(): Promise<TotkAmiibo[]> {
        const route = LATEST_DEPLOYMENT.routes.getTotkAmiibo;
        const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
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
                'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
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
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'next-router-state-tree': route.stateTree(),
            'rsc': 1
        });

        return TotkRsc.decodePlayReport(data);
    }

    /** / -> /totk/schema-stones/my */
    async getTotkSchemaStones(): Promise<TotkSchemaStone[]> {
        const route = LATEST_DEPLOYMENT.routes.getTotkSchemaStones;
        const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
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
                'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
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
                'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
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
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'next-router-state-tree': route.stateTree(),
            'rsc': 1
        });

        return TotkRsc.decodeItemBox(data);
    }

    /** / -> /totk/voice-memories */
    async getTotkVoiceMemories(): Promise<TotkVoiceMemoryData> {
        const route = LATEST_DEPLOYMENT.routes.getTotkVoiceMemories;
        const data = await this.fetchRSC(route.buildUrl(), 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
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
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'next-router-state-tree': route.stateTree(),
            'rsc': 1
        });

        return BotwRsc.decodeProfile(data);
    }

    /** / -> /botw/complete-guide */
    async createBotwPorterSession(): Promise<{ isSuccess: boolean }> {
        const action = LATEST_DEPLOYMENT.actions.createBotwPorterSession;
        const data = await this.fetchRSC(
            action.buildUrl(),
            'POST',
            ["0", "abc12", "complete-guide"],
            {
                'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
                'next-router-state-tree': action.stateTree(),
                'next-action': action.action
            }
        )

        return BotwRsc.decodeCreatePorterSession(data)
    }

    /** / -> /botw/complete-guide */
    async getBotwCompleteGuide(): Promise<BotwCompleteGuide> {
        const route = LATEST_DEPLOYMENT.routes.getBotwCompleteGuide;
        const data = await this.fetchRSC(
            route.buildUrl(),
            'GET',
            undefined,
            {
                'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
                'next-router-state-tree': route.stateTree(),
                'rsc': 1
            },
            'binary'
        )

        debug(data)
        return BotwRsc.decodeCompleteGuide(data)
    }

    static async loginWithCoral(coral: CoralApiInterface, user: NintendoAccountUserCoral) {
        const webServiceToken = await coral.getWebServiceToken(ZELDA_NOTES_WEBSERVICE_ID);
        return this.loginWithWebServiceToken(webServiceToken.accessToken, user);
    }

    static async loginWithWebServiceToken(
        webserviceToken: string,
        user: NintendoAccountUserCoral
    ) {
        // todo: why prototype?
        const a5_token = await this.prototype.getA5Token(webserviceToken);
        debug('logged in to Zelda Notes with Nintendo Account user %s (id: %s)', user.nickname, user.id);
        return {
            a5_token,
        }
    }

    static async createWithCoral(coral: CoralApiInterface, user: NintendoAccountUserCoral) {
        const data = await this.loginWithCoral(coral, user);
        debug('creating Zelda Notes API instance with a5_token %s', data.a5_token.replace(/^(.{6}).*/, '$1****'));
        return { zeldaNotesAPI: this.createWithSavedToken(data.a5_token) };
    }

    static createWithSavedToken(a5_token: string) {
        return new this(a5_token);
    }
}
