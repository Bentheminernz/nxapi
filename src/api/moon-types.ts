export interface MoonError {
    type: string; // "https://moon.nintendo.com/errors/v1/401/invalid_token"
    status: number; // 401
    errorCode: string; // "invalid_token"
    title: string; // "UnauthorizedException"
    detail: string; // ""
    instance: string;
}

/** GET /v1/users/{nintendoAccountId} */
export interface User {
    nintendoAccountId: string;
    nickname: string;
    country: string; // "GB"
    language: string; // "en-GB"
    miiUri: {
        extraLarge: string;
        large: string;
        medium: string;
        small: string;
        extraSmall: string;
    };
    analyticsOptedIn: boolean;
    acceptedNotification: {
        all: boolean;
    };
    notices: string[];
    createdAt: number;
    updatedAt: number;
}

/** GET /v1/users/{nintendoAccountId}/smart_devices */
export interface SmartDevices {
    count: number;
    items: SmartDevice[];
}

export interface SmartDevice {
    /** UUID v4, for iOS devices this is uppercase hex, for Android devices this is lowercase hex?? */
    id: string;
    nintendoAccountId: string;
    bundleId: string;
    os: SmartDeviceOS;
    osVersion: string;
    modelName: string;
    timeZone: string;
    appVersion: {
        displayedVersion: string; // "1.15.1", "1.16.0"
        internalVersion: number; // 305, 247
    };
    osLanguage: string;
    appLanguage: string;
    notificationToken: string | null;
    updateRequired: boolean;
    createdAt: number;
    updatedAt: number;
}
export enum SmartDeviceOS {
    IOS = 'IOS',
    ANDROID = 'ANDROID',
}

/** GET /v1/users/{nintendoAccountId}/devices */
export interface Devices {
    count: number;
    items: PairedDevice[];
}

export interface PairedDevice {
    deviceId: string;
    device: Device;
    nintendoAccountId: string;
    label: string;
    parentalControlSettingState: ParentalControlSettingState;
    hasNewMonthlySummary: boolean;
    hasFirstDailySummary: boolean;
    createdAt: number;
    updatedAt: number;
}

export interface Device {
    id: string;
    notificationToken: string;
    timeZone: string;
    language: string;
    region: string; // "EUROPE"
    serialNumber: string;
    firmwareVersion: {
        displayedVersion: string; // "13.2.1"
        internalVersion: number; // 852481
    };
    links: {
        pairingCode: {
            code: string;
            createdAt: number;
            expiresAt: number;
        };
    };
    activated: boolean;
    synchronizedUnlockCode: string;
    synchronizedParentalControlSetting: {
        synchronizedEtag: string;
        synchronizedAt: number;
    };
    lastOnlineCheckedAt: number;
    alarmSetting: {
        visibility: AlarmStatus;
        invisibleUntil: number;
    };
    createdAt: number;
    updatedAt: number;
}

export enum AlarmStatus {
    VISIBLE = 'VISIBLE',
    INVISIBLE = 'INVISIBLE',
}

/** GET /v1/devices/{deviceId}/daily_summaries */
export interface DailySummaries {
    count: number;
    items: DailySummary[];
    updatedRecently: boolean;
}

export interface DailySummary {
    deviceId: string;
    date: string; // "2022-03-14"
    result: DailySummaryResult;
    playingTime: number;
    exceededTime: number | null;
    disabledTime: number;
    miscTime: number;
    importantInfos: ImportantInfo[];
    notices: Notice[];
    observations: Observation[];
    playedApps: PlayedTitle[];
    anonymousPlayer: AnonymousPlayer | null;
    devicePlayers: DevicePlayer[];
    timeZoneUtcOffsetSeconds: number;
    lastPlayedAt: number | null;
    createdAt: number;
    updatedAt: number;
}
export enum DailySummaryResult {
    CALCULATING = 'CALCULATING',
    ACHIEVED = 'ACHIEVED',
    UNACHIEVED = 'UNACHIEVED',
}
export enum ImportantInfo {
    DID_WRONG_UNLOCK_CODE = 'DID_WRONG_UNLOCK_CODE',
}
export enum Notice {
    DID_ALARM_MAKE_INVISIBLE = 'DID_ALARM_MAKE_INVISIBLE',
}

export interface Title {
    applicationId: string;
    title: string;
    imageUri: {
        extraSmall: string;
        small: string;
        medium: string;
        large: string;
        extraLarge: string;
    };
    hasUgc: boolean;
    shopUri: string;
    firstPlayDate: string | null;
}

export interface ObservationTitleDownloaded {
    type: 'DID_APP_DOWNLOAD_START';
    applications: ObservationTitleDownloadedTitle[];
}
export interface ObservationTitleDownloadedTitle extends Title {
    firstPlayDate: null;
}

export type Observation = ObservationTitleDownloaded;

export interface PlayedTitle extends Title {
    firstPlayDate: string;
}

export interface AnonymousPlayer {
    playingTime: number;
    playedApps: DevicePlayerTitle[];
}

export interface DevicePlayer extends AnonymousPlayer {
    playerId: string;
    nickname: string;
    imageUri: string;
}

export interface DevicePlayerTitle {
    applicationId: string;
    firstPlayDate: string;
    playingTime: number;
}

/** GET /v1/devices/{deviceId}/monthly_summaries */
export interface MonthlySummaries {
    count: number;
    indexes: string[]; // ["2022-02", ...]
    items: MonthlySummariesMonthlySummary[];
}
export interface MonthlySummariesMonthlySummary {
    deviceId: string;
    month: string; // "2022-02"
}

/** GET /v1/devices/{deviceId}/monthly_summaries/{month} */
export interface MonthlySummary {
    deviceId: string;
    month: string; // "2022-02"
    dailySummaries: Record<string, MonthlySummaryDailySummary>;
    playingDays: number;
    playedApps: MonthlySummaryPlayedTitle[];
    insights: MonthlySummaryInsights;
    devicePlayers: MonthlySummaryDevicePlayer[];
    includedMajorVersions: number[];
    createdAt: number;
    updatedAt: number;
}
export interface MonthlySummaryDevicePlayer {
    playerId: string;
    nickname: string;
    imageUri: string;
    dailySummaries: Record<string, MonthlySummaryDailySummary>;
    insights: MonthlySummaryInsights;
}
export interface MonthlySummaryDailySummary {
    date: string;
    result: 'ACHIEVED';
    playingTime: number;
}
export interface MonthlySummaryPlayedTitle extends PlayedTitle {
    playingDays: number;
    position: MonthlySummaryTitleRankingPosition;
}
export interface MonthlySummaryInsights {
    thisMonth: {
        averagePlayingTime: number;
        playingDays: number;
        playingTime: number;
    };
    previousMonth: {
        averagePlayingTime: number;
        playingDays: number;
        playingTime: number;
    } | null;
    rankings: {
        byDay: MonthlySummaryTitleRanking[];
        byTime: MonthlySummaryTitleRanking[];
    };
}
export interface MonthlySummaryTitleRanking {
    applicationId: string;
    units: number;
    position: MonthlySummaryTitleRankingPosition;
    ratio: number;
}
export enum MonthlySummaryTitleRankingPosition {
    UP = 'UP',
    STAY = 'STAY',
    DOWN = 'DOWN',
    NEW = 'NEW',
}

/** GET /v1/devices/{deviceId}/parental_control_setting_state */
export interface ParentalControlSettingState {
    deviceId: string;
    targetEtag: string;
    synchronizationStatus: SynchronizationStatus;
    createdAt: number;
    updatedAt: number;
}

export enum SynchronizationStatus {
    SYNCHRONIZED = 'SYNCHRONIZED',
    NOTIFIED = 'NOTIFIED',
    PENDING = 'PENDING',
    FAILED = 'FAILED',
}

/** GET /v2/actions/chat/fetchCameraChatRequests */
export interface V2FetchCameraChatRequestsResponse {
    friendships: Record<string, unknown>; // TODO: Figure out what friendships are
    requests: unknown[];
}

/** GET /v2/actions/announcement/fetchAnnouncements */
export interface V2FetchAnnouncementsResponse {
    announcements: V2Announcement[];
    relatedLinks: V2RelatedLink[];
}

export interface V2Announcement {
    announcementId: number;
    description: string;
    links: V2AnnouncementLink[];
    publishedAt: number;
    title: string;
}

export interface V2AnnouncementLink {
    link: string;
    linkText: string;
}

export interface V2RelatedLink {
    announcementId: number;
    description: string;
    link: string;
    publishedAt: number;
    thumbnailUri: string;
    title: string;
}

/** GET /v2/actions/chat/fetchChatSetting */
export interface V2FetchChatSettingResponse {
    chatRequestsInfo: V2ChatRequestInfo[];
}

export interface V2ChatRequestInfo {
    acceptedRequests: unknown[];
    chatDevicePlayer: V2ChatDevicePlayer;
    friendships: Record<string, unknown>;
    unacceptedRequests: unknown[];
}

export interface V2ChatDevicePlayer {
    profile: V2PlayerProfile;
    requiredAction: V2ChatRequiredAction;
}

export enum V2ChatRequiredAction {
    SHOW_SELF = 'SHOW_SELF',
    CHECK_FAMILY_RELATIONSHIP = 'CHECK_FAMILY_RELATIONSHIP',
}

/** GET /v2/actions/playSummary/fetchDailySummaries */
export interface V2FetchDailySummariesResponse {
    dailySummaries: V2DailySummary[];
    friendships: Record<string, unknown>; // TODO: Figure out what friendships are
    lastUpdatedAt: number;
}

export interface V2DailySummary {
    date: string;
    disabledTime: number;
    events: V2DailySummaryEvents;
    exceededTime: number;
    featuredGameIconURL?: V2ImageUri;
    miscTime: number;
    nonFeaturedGameCount?: number;
    players: V2Player[];
    playingTime: number;
    result: DailySummaryResult;
    timeZoneUtcOffsetSeconds: number;
}

export interface V2DailySummaryEvents {
    oneTimeUnlockByGameChat?: boolean;
    downloadedGames?: V2DailySummaryDownloadedGame[];
}

export interface V2DailySummaryDownloadedGame {
    applicationId: string;
    hasUgc: boolean;
    imageUri: V2ImageUri;
    shopUri: string;
    title: string;
}

export interface V2Player {
    chatHistory: unknown[];
    firstChattedFriendshipIds: unknown[];
    playedGames: V2PlayedGame[];
    playingTime: number;
    profile: V2PlayerProfile;
}

export interface V2PlayerProfile {
    imageUri: string;
    nickname: string;
    nsaId: string;
    playerId: string;
}

export interface V2PlayedGame {
    meta: V2GameMeta;
    playingTime: number;
}

export interface V2GameMeta {
    applicationId: string;
    hasUgc: boolean;
    imageUri: V2ImageUri;
    shopUri: string;
    title: string;
}

export interface V2ImageUri {
    extraLarge: string;
    extraSmall: string;
    large: string;
    medium: string;
    small: string;
}

/** GET /v2/actions/playSummary/fetchLatestMonthlySummary */
export interface V2FetchLatestMonthlySummaryResponse {
    available: V2MonthlySummaryMonth[];
    friendships: Record<string, unknown>;
    month: number;
    summary: V2MonthlySummary;
    year: number;
}

export interface V2MonthlySummaryMonth {
    month: number;
    year: number;
}

export interface V2MonthlySummary {
    overall: V2MonthlySummaryOverall;
    players: V2MonthlySummaryPlayer[];
}

export interface V2MonthlySummaryOverall {
    chat: V2MonthlySummaryChat;
    dailyStats: V2MonthlySummaryDailyStat[];
    ranking: V2MonthlySummaryRanking[];
    stat: V2MonthlySummaryStat;
}

export interface V2MonthlySummaryChat {
    players: unknown[];
}

export interface V2MonthlySummaryDailyStat {
    date: string;
    games: Record<string, V2MonthlySummaryGameStat>;
    totalTime: number;
}

export interface V2MonthlySummaryGameStat {
    totalTime: number;
}

export interface V2MonthlySummaryRanking {
    position: MonthlySummaryTitleRankingPosition;
    stat: V2MonthlySummaryRankingStat;
}

export interface V2MonthlySummaryRankingStat {
    meta: V2GameMeta;
    players: V2PlayerProfile[];
    totalDays: number;
}

export interface V2MonthlySummaryStat {
    averageTime: number;
    totalDays: number;
}

export interface V2MonthlySummaryPlayer {
    profile: V2PlayerProfile;
    summary: V2MonthlySummaryPlayerSummary;
}

export interface V2MonthlySummaryPlayerSummary {
    chat: V2MonthlySummaryChat;
    dailyStats: V2MonthlySummaryDailyStat[];
    ranking: V2MonthlySummaryRanking[];
    stat: V2MonthlySummaryStat;
}

/** GET /v2/actions/playSummary/fetchMonthlySummary */
export interface V2FetchMonthlySummaryResponse {
    friendships: Record<string, unknown>;
    summary: V2MonthlySummary;
}

/** GET /v3/actions/parentalControlSetting/fetchParentalControlSetting */
export interface V3FetchParentalControlSettingResponse {
    ownedDevice: V3OwnedDevice;
    parentalControlSetting: V3ParentalControlSetting;
}

export interface V3OwnedDevice {
    createdAt: number;
    device: V3Device;
    deviceId: string;
    hasFirstDailySummary: boolean;
    hasNewMonthlySummary: boolean;
    label: string;
    parentalControlSettingStatus: SynchronizationStatus;
}

export interface V3Device {
    externalNickname: string;
    extraPlayingTime: unknown | null;
    iconUri: V3DeviceIconUri;
    id: string;
    platformGeneration: string;
    region: string;
    serialNumber: string;
    synchronizedUnlockCode: string;
}

export interface V3DeviceIconUri {
    darkTheme: V3DeviceIconSize;
    lightTheme: V3DeviceIconSize;
}

export interface V3DeviceIconSize {
    middle: string;
    small: string;
}

export interface V3ParentalControlSetting {
    createdAt: number;
    customSettings: V3CustomSettings;
    deviceId: string;
    etag: string;
    functionalRestrictionLevel: string;
    playTimerRegulations: V3PlayTimerRegulations;
    unlockCode: string;
    updatedAt: number;
    whitelistedApplicationList: V3WhitelistedApplication[];
}

export interface V3CustomSettings {
    ageRestriction: V3AgeRestriction;
    ratingOrganization: string;
    snsPostRestriction: string;
    ugcRestriction: V3UgcRestriction;
    vrRestriction: string;
    vrRestrictionEtag: string;
}

export interface V3AgeRestriction {
    ratingAge: number;
    restriction: string;
}

export interface V3UgcRestriction {
    applicationList: V3UgcRestrictionApplication[];
    restriction: string;
}

export interface V3UgcRestrictionApplication {
    applicationId: string;
    imageUri: string;
    restriction: string;
    title: string;
}

export interface V3PlayTimerRegulations {
    bedtimeStartingTime: V3TimeOfDay;
    dailyRegulations: V3DayRegulations;
    eachDayOfTheWeekRegulations: V3EachDayOfTheWeekRegulations;
    restrictionMode: string;
    timerMode: string;
}

export interface V3TimeOfDay {
    hour: number;
    minute: number;
}

export interface V3DayRegulations {
    bedtime: V3BedtimeRegulation;
    timeToPlayInOneDay: V3TimeLimitRegulation;
}

export interface V3BedtimeRegulation {
    enabled: boolean;
    endingTime: V3TimeOfDay | null;
    startingTime: V3TimeOfDay;
}

export interface V3TimeLimitRegulation {
    enabled: boolean;
    limitTime: number | null;
}

export interface V3EachDayOfTheWeekRegulations {
    friday: V3DayRegulations;
    monday: V3DayRegulations;
    saturday: V3DayRegulations;
    sunday: V3DayRegulations;
    thursday: V3DayRegulations;
    tuesday: V3DayRegulations;
    wednesday: V3DayRegulations;
}

export interface V3WhitelistedApplication {
    applicationId: string;
    firstPlayDate: string | null;
    imageUri: string;
    safeLaunch: string;
    title: string;
}

/** GET /v2/actions/user/fetchUser */
export interface V2FetchUserResponse {
    user: V2User;
}

export interface V2User {
    acceptedNotification: V2UserNotification;
    analyticsOptedIn: boolean;
    country: string;
    createdAt: number;
    iconUri: V2ImageUri;
    language: string;
    miiUri: V2ImageUri;
    nickname: string;
    nintendoAccountId: string;
    notices: unknown[];
    updatedAt: number;
}

export interface V2UserNotification {
    all: boolean;
    announcement: boolean;
    relatedChildren: boolean;
    unlockCodeEntry: boolean;
}
