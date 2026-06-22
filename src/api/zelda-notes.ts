import createDebug from '../util/debug.js';
import { CoralApiInterface, NintendoAccountUserCoral } from './coral.js';
import { getSetCookies } from 'undici';
import { decodeTotkProfileRsc, decodeTotkAmiiboRsc, decodeTotkAmiiboResponseRsc, decodeTotkProfileAchievementDetailRsc, decodeTotkPlayReportRsc, decodeTotkSchemaStonesRsc } from 'zelda-notes-types/rsc';
import type { TotkProfile, TotkAmiibo, TotkProfileAchievementId, TotkProfileAchievementDetailResponse } from 'zelda-notes-types/types';
import { getLatestDeployment } from 'zelda-notes-types/deployments';
import { TotkPlayReport } from '../../../zelda-notes/zelda-notes-types/dist/types/TotkPlayReport.js';
import { TotkSchemaStone } from '../../../zelda-notes/zelda-notes-types/dist/types/TotkSchemaStones.js';

const debug = createDebug('nxapi:api:zelda-notes');

export const ZELDA_NOTES_WEBSERVICE_ID = 5935781783175168
export const ZELDA_NOTES_WEBSERVICE_URL = 'https://api.lp1.87abc152.srv.nintendo.net';
const LATEST_DEPLOYMENT = getLatestDeployment();

export default class ZeldaNotesApi {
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
        url: string, method = 'GET', body?: unknown, headers?: object
    ) {
        const response = await fetch(ZELDA_NOTES_WEBSERVICE_URL + url, {
            method,
            headers: Object.assign({
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
                'x-deployment-id': LATEST_DEPLOYMENT.deploymentId,
            }, headers),
            body: body ? JSON.stringify(body) : undefined
        });
        debug('fetchRSC request', { url, method, headers, body: body ? JSON.stringify(body) : undefined });

        const responseText = await response.text();
        debug('response: %s', responseText);
        return responseText;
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
        const data = await this.fetchRSC('/totk/profile', 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'rsc': 1
        });

        return decodeTotkProfileRsc(data);
    }

    /** / -> /totk/profile/achievement/{achievementId} */
    async getTotkAchievementData(achievementId: TotkProfileAchievementId): Promise<TotkProfileAchievementDetailResponse> {
        const data = await this.fetchRSC(`/totk/profile/achievement/${achievementId}`, 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'next-router-state-tree': LATEST_DEPLOYMENT.routes.getTotkAchievementDetail.stateTree({ achievementId }),
            'rsc': 1
        });

        return decodeTotkProfileAchievementDetailRsc(data);
    }

    /** / -> /totk/amiibo */
    async getTotkAmiiboData(): Promise<TotkAmiibo[]> {
        const data = await this.fetchRSC('/totk/amiibo', 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'next-router-state-tree': LATEST_DEPLOYMENT.routes.getTotkAmiibo.stateTree(),
            'rsc': 1
        });

        return decodeTotkAmiiboResponseRsc(data).data;
    }

    /** / -> /totk/amiibo/ -> /totk/amiibo/{id}/zoom -> tap-to-refresh */
    async getSpecificTotkAmiiboData(amiiboId: string): Promise<TotkAmiibo> {
        // This API doesn't use RSC, it actually uses a Server Action Response (SAR) but, 
        // the response is still encoded in the same way as the RSC responses so we can reuse the same decoder
        const data = await this.fetchRSC(`/totk/amiibo/${amiiboId}`, 'POST',
            ["1", amiiboId],
            {
                'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
                'next-action': LATEST_DEPLOYMENT.actions.getTotkAmiiboDetail.action,
                'next-router-state-tree': LATEST_DEPLOYMENT.actions.getTotkAmiiboDetail.stateTree({ id: amiiboId }),
            }
        );

        return decodeTotkAmiiboRsc(data).data;
    }

    /** / -> /totk/play-report */
    async getTotkPlayReport(): Promise<TotkPlayReport> {
        const data = await this.fetchRSC('/totk/play-report', 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'next-router-state-tree': LATEST_DEPLOYMENT.routes.getTotkPlayReport.stateTree(),
            'rsc': 1
        });

        return decodeTotkPlayReportRsc(data);
    }

    /** / -> /totk/schema-stones/my */
    async getTotkSchemaStones(): Promise<TotkSchemaStone[]> {
        const data = await this.fetchRSC('/totk/schema-stones/my', 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'next-router-state-tree': LATEST_DEPLOYMENT.routes.getTotkSchemaStones.stateTree(),
            'rsc': 1
        });

        return decodeTotkSchemaStonesRsc(data).data;
    }

    /** / -> /totk/schema-stones/my -> /totk/schema-stones/my/{schemaStoneId} */
    async getTotkSchemaStoneShareImage(schemaStoneId: string, lang: string = 'en-GB'): Promise<string> {
        return `${ZELDA_NOTES_WEBSERVICE_URL}/totk/schema-stones/${schemaStoneId}/shareImage.webp?lang=${lang}`;
    }
    
    /** / -> /totk/schema-stones/my -> /totk/schema-stones/my/{schemaStoneId} -> tap-send-console */
    async sendTotkSchemaStoneToConsole(schemaStoneId: string) {
        await this.fetchRSC(`/totk/schema-stones/my/${schemaStoneId}`, 'POST',
            [[schemaStoneId]],
            {
                'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
                'next-action': LATEST_DEPLOYMENT.actions.sendTotkSchemaStoneToConsole.action,
                'next-router-state-tree': LATEST_DEPLOYMENT.actions.sendTotkSchemaStoneToConsole.stateTree({ schemaStoneId }),
            }
        )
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