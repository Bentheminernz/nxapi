import React, { useCallback } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTransition } from 'react';
import { Media } from '../../../api/coral-types.js';
import { User } from '../util.js';
import ipc, { events } from '../ipc.js';
import { RequestState, useAsync, useEventListener, useAccentColour, useColourScheme, Root } from '../util.js';
import { DEFAULT_ACCENT_COLOUR, TEXT_COLOUR_DARK, TEXT_COLOUR_LIGHT } from '../constants.js';
import Button from '../components/button.js';
import { ViewMediaProps } from './index.js';

export interface AllMediaProps {
    user: string;
}

export default function AllMediaWindow(props: AllMediaProps) {
    const [accent_colour, setAccentColour] = React.useState(() => ipc.getAccentColour());
    useEventListener(events, 'systemPreferences:accent-colour', setAccentColour, []);

    const [token, setToken] = useAsync(useCallback(() => ipc.getNintendoAccountCoralToken(props.user), [ipc, props.user]));
    const [nsoAccount, setNsoAccount] = useAsync(useCallback(() => token ? ipc.getSavedCoralToken(token) : Promise.resolve(null), [ipc, token]));
    const [mediaItems, , media_state, forceRefreshMedia] = useAsync(
        useCallback(() => token ? ipc.getNsoMedia(token) : Promise.resolve(null), [ipc, token])
    );

    useEventListener(events, 'window:refresh', forceRefreshMedia, []);

    const user: User<true> | null = nsoAccount && token ? {
        user: nsoAccount.user,
        nso: nsoAccount,
        nsotoken: token,
        moon: null,
        moontoken: undefined
    } : null;

    return <Root title="All Media" scrollable>
        <View style={styles.scrollContent}>
            {media_state === RequestState.LOADING &&
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={'#' + (accent_colour ?? DEFAULT_ACCENT_COLOUR)} />
                </View>
            }
            {media_state === RequestState.LOADED && mediaItems && mediaItems.length === 0 && <Text>No media found.</Text>}
            {user && mediaItems &&
                <AllMedia mediaItems={mediaItems} user={user} accent_colour={accent_colour ?? DEFAULT_ACCENT_COLOUR}/>
            }
        </View>
    </Root>
}

function AllMedia(props: {
    mediaItems: Media[];
    user: User<true>;
    accent_colour: string;
}) {
    const theme = useColourScheme() === 'light' ? light : dark;
    const accent_colour = useAccentColour();
    const [isPending, startTransition] = useTransition();

    return <View style={styles.main}>
        <Text style={[styles.header, theme.text]}>All Media</Text>
        <View style={styles.mediaGrid}>
            {props.mediaItems.map(media => (
                <MediaGridItem media={media} user={props.user} key={media.id} />
            ))}
        </View>
        <View style={styles.buttons}>
            <Button title="Close"
                onPress={() => window.close()}
                color={'#' + accent_colour}
                primary autoFocus
            />
        </View>
    </View>
}

function MediaGridItem(props: {
    media: Media;
    user: User<true>;
}) {
    const theme = useColourScheme() === 'light' ? light : dark;

    const onPress = useCallback(() => {
        ipc.showMediaModal({
            user: props.user.user.id,
            image: props.media.id,
        });
    }, [ipc, props.user.user.id, props.media.id]);

    return <TouchableOpacity onPress={onPress} style={styles.mediaItem}>
        <Image source={{uri: props.media.thumbnailUri}} style={styles.mediaImage} />
        {props.media.type === 'video' &&
            <View style={styles.videoBadge}>
                <Text style={styles.videoBadgeText}>
                    {String(Math.floor(props.media.videoDuration / 1000 % 60)).padStart(2, '0')} sec
                </Text>
            </View>
        }
        <Text style={[styles.mediaName, theme.text]} numberOfLines={1}>{props.media.appName}</Text>
    </TouchableOpacity>;
}

const light = StyleSheet.create({
    text: {
        color: TEXT_COLOUR_LIGHT,
    },
});

const dark = StyleSheet.create({
    text: {
        color: TEXT_COLOUR_DARK,
    },
});

const styles = StyleSheet.create({
    scrollContent: {
        padding: 20,
        paddingTop: 10,
        paddingBottom: 30,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: 200,
    },
    main: {
        minWidth: 300,
    },
    header: {
        fontSize: 20,
        fontWeight: '600',
        marginBottom: 20,
    },
    mediaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    mediaItem: {
        width: '31%',
        minWidth: 100,
    },
    mediaImage: {
        width: '100%',
        aspectRatio: 16 / 9,
        borderRadius: 8,
        backgroundColor: '#00000011',
    },
    mediaName: {
        marginTop: 4,
        fontSize: 11,
        textAlign: 'center',
    },
    buttons: {
        marginTop: 20,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 6,
    },
    videoBadge: {
        position: 'absolute',
        right: 4,
        bottom: 24,
        paddingHorizontal: 5,
        paddingVertical: 2,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        borderRadius: 3,
    },
    videoBadgeText: {
        color: 'white',
        fontSize: 10,
        fontWeight: '500',
    },
});