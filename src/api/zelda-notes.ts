import createDebug from '../util/debug.js';
import { CoralApiInterface, NintendoAccountUserCoral } from './coral.js';
import { getSetCookies } from 'undici';
import { decodeTotkProfileRsc } from 'zelda-notes-types/rsc';
import type { TotkProfile } from 'zelda-notes-types';

const debug = createDebug('nxapi:api:zelda-notes');

export const ZELDA_NOTES_WEBSERVICE_ID = 5935781783175168
export const ZELDA_NOTES_WEBSERVICE_URL = 'https://api.lp1.87abc152.srv.nintendo.net';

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
            }, headers)
        });
        return response.text()
    }
    
    /** * */
    async getA5Token(GWT: string): Promise<string> {
        const url = ZELDA_NOTES_WEBSERVICE_URL + '/auth';
        const opts: RequestInit = {
            method: 'GET',
            headers: {
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
                'X-GameWebToken': GWT,
            }
        };

        debug('zelda auth request', { url, method: opts.method, headers: opts.headers, body: opts.body });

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
    async getTotkPlayData(): Promise<TotkProfile> {
        const data = await  this.fetchRSC('/totk/profile', 'GET', undefined, {
            'Cookie': `a5_token=${this.a5_token}; lang=en-GB;`,
            'rsc': 1
        });

        return decodeTotkProfileRsc(data);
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