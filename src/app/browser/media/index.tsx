import React, { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Media } from '../../../api/coral-types.js';
import ipc, { events } from '../ipc.js';
import { RequestState, useAsync, useEventListener, useAccentColour, useColourScheme, Root } from '../util.js';
import { DEFAULT_ACCENT_COLOUR, TEXT_COLOUR_DARK, TEXT_COLOUR_LIGHT } from '../constants.js';
import Button from '../components/button.js';

export interface ViewMediaProps {
    user: string;
    image: string;
}

export default function MediaWindow(props: ViewMediaProps) {
    const [accent_colour, setAccentColour] = React.useState(() => ipc.getAccentColour());
    useEventListener(events, 'systemPreferences:accent-colour', setAccentColour, []);

    const [token, setToken] = useAsync(useCallback(() => ipc.getNintendoAccountCoralToken(props.user), [ipc, props.user]));
    const [mediaItems, , media_state, forceRefreshMedia] = useAsync(
        useCallback(() => token ? ipc.getNsoMedia(token) : Promise.resolve(null), [ipc, token])
    );
    const media = mediaItems?.find(m => m.id === props.image) || null;

    useEventListener(events, 'window:refresh', forceRefreshMedia, []);

    if (mediaItems && !media) throw new Error('Media item not found');

    return <Root title={media ? media.appName : 'Media'} autoresize>
        {media ?
            <Media media={media} /> : 
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={'#' + (accent_colour ?? DEFAULT_ACCENT_COLOUR)} />
            </View>
        }
    </Root>
}

function Media(props: {
    media: Media;
}) {
    const theme = useColourScheme() === 'light' ? light : dark;
    const accent_colour = useAccentColour();
    const { t, i18n } = useTranslation('media_window');
    const media = props.media;

    const onSave = useCallback(() => {
        ipc.saveMediaItem(media);
    }, [media]);

    return <View style={styles.main}>
        <View style={styles.content}>
            <Text style={[styles.mediaTitle, theme.text]}>{media.appName}</Text>
            <Text style={[theme.text, { marginBottom: 20 }]}>
                {new Date(media.capturedAt * 1000).toLocaleDateString()}
            </Text>

            {media.type === 'video' ? (
                <video
                    src={media.contentUri}
                    style={styles.mediaVideo}
                    controls
                    poster={media.thumbnailUri}
                />
            ) : (
                <img
                    src={media.contentUri}
                    style={styles.mediaImage}
                    alt={media.appName}
                />
            )}
        </View>

        <View style={styles.buttons}>
            <Button title={t('save')}
                onPress={onSave}
                color={'#' + (accent_colour ?? DEFAULT_ACCENT_COLOUR)}
            />

            <Button title={t('close')}
                onPress={() => window.close()}
                color={'#' + (accent_colour ?? DEFAULT_ACCENT_COLOUR)}
                primary autoFocus
            />
        </View>
    </View>
}

const styles = StyleSheet.create({
    main: {
        paddingVertical: 20,
        paddingHorizontal: 20,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: 200,
    },
    mediaImage: {
        maxWidth: '100%',
        maxHeight: 400,
        width: 'auto',
        height: 'auto',
        backgroundColor: '#000',
        borderRadius: 8,
        objectFit: 'contain',
    },
    mediaVideo: {
        maxWidth: '100%',
        maxHeight: 400,
        width: 'auto',
        height: 'auto',
        backgroundColor: '#000',
        borderRadius: 8,
        objectFit: 'contain',
    },

    content: {
        flexDirection: 'column',
        alignItems: 'center',
    },
    mediaTitle: {
        fontSize: 18,
        fontWeight: '600',
        textAlign: 'center',
    },

    buttons: {
        marginTop: 20,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 6
    }
})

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
