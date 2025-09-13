import React, { useCallback } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTransition } from 'react';
import { Media } from '../../../api/coral-types.js';
import { User } from '../util.js';
import ipc, { events } from '../ipc.js';
import { RequestState, useAsync, useEventListener, useAccentColour, useColourScheme, Root } from '../util.js';
import { DEFAULT_ACCENT_COLOUR, TEXT_COLOUR_DARK, TEXT_COLOUR_LIGHT } from '../constants.js';
import Button from '../components/button.js';
import { ViewMediaProps } from './index.js';
import { MediaItem } from '../main/media.js';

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

    return <Root title="All Media" autoresize>
        {media_state === RequestState.LOADING && <Text>Loading...</Text>}
        {media_state === RequestState.LOADED && mediaItems && mediaItems.length === 0 && <Text>No media found.</Text>}
        {user && mediaItems && 
            <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 10, paddingBottom: 30, minWidth: 400, minHeight: 300 }}>
                <AllMedia mediaItems={mediaItems} user={user} accent_colour={accent_colour ?? DEFAULT_ACCENT_COLOUR}/>
            </ScrollView>
        }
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
                <MediaItem media={media} user={props.user} token={props.user.nsotoken} key={media.id} />
            ))}
        </View>
    </View>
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
    main: {
        padding: 20,
        paddingTop: 10,
        paddingBottom: 30,
        minWidth: 400,
        minHeight: 300,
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
    media: {
        width: 120,
        height: 120,
        borderRadius: 8,
        overflow: 'hidden',
        backgroundColor: '#00000011',
        justifyContent: 'center',
        alignItems: 'center',
    },
    mediaImage: {
        width: '100%',
        height: '100%',
        objectFit: 'cover',
    },
});