import React from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import ipc from '../ipc.js';
import { useColourScheme, User } from '../util.js';
import { Media } from '../../../api/coral-types.js';
import { TEXT_COLOUR_DARK, TEXT_COLOUR_LIGHT } from '../constants.js';
import Section from './section.js';

export default function MediaItems(props: {
    user: User<true>;
    media: Media[];
    loading?: boolean;
    error?: Error;
}) {
    const { t, i18n } = useTranslation('main_window', { keyPrefix: 'media_section' });
    console.log('Media:', props.media);

    if (!Array.isArray(props.media)) return null;
    if (!props.media.length) return null;

    return <Section title={t('title')} loading={props.loading} error={props.error}
        errorKey={[props.user.nsotoken, 'media']}
    >
        <ScrollView horizontal>
            <View style={styles.content}>
                {props.media.map(m => <MediaItem key={m.id} media={m} token={props.user.nsotoken} />)}
            </View>
        </ScrollView>
    </Section>;
}

function MediaItem(props: {
    media: Media;
    token?: string;
}) {
    const theme = useColourScheme() === 'light' ? light : dark;

    const content = <View style={styles.media}>
        <Image source={{uri: props.media.thumbnailUri, width: 120, height: 120}} style={styles.mediaImage} />

        <Text style={[styles.mediaName, theme.text]}>{props.media.appName}</Text>
    </View>;

    return content;
}

const styles = StyleSheet.create({
    content: {
        paddingBottom: 16,
        paddingLeft: ipc.platform === 'win32' ? 24 : 20,
        paddingRight: ipc.platform === 'win32' ? 10 : 6,
        flexDirection: 'row',
    },
    mediaContainer: {
        marginRight: 14,
    },
    media: {
        width: 120,
        alignItems: 'center',
    },
    mediaImage: {
        borderRadius: 8,
    },
    mediaName: {
        marginTop: 6,
        fontSize: 12,
        textAlign: 'center',
    },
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
