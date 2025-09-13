import React, { useCallback } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import ipc from '../ipc.js';
import { useColourScheme, User } from '../util.js';
import { Media } from '../../../api/coral-types.js';
import { TEXT_COLOUR_DARK, TEXT_COLOUR_LIGHT } from '../constants.js';
import Section from './section.js';
import Button from '../components/button.js';

export default function MediaItems(props: {
    user: User<true>;
    media: Media[];
    loading?: boolean;
    error?: Error;
}) {
    const { t, i18n } = useTranslation('main_window', { keyPrefix: 'media_section' });
    if (!Array.isArray(props.media)) return null;
    if (!props.media.length) return null;

    const onPress = useCallback(() => {
        ipc.showAllMediaWindow({user: props.user.user.id});
    }, [ipc, props.user.user.id]);

    return <Section title={t('title')} loading={props.loading} error={props.error}
        errorKey={[props.user.nsotoken, 'media']}
    >
        <View style={{ alignSelf: 'flex-end', marginBottom: 8 }}>
            <Button title={t('view_all')} onPress={onPress} />
        </View>
        <ScrollView horizontal
            contentContainerStyle={styles.content}
        >
            {props.media.slice(0, 10).map(m => <MediaItem key={m.id} media={m} user={props.user} token={props.user.nsotoken} />)}
        </ScrollView>
    </Section>;
}

export function MediaItem(props: {
    media: Media;
    user: User<true>;
    token?: string;
}) {
    const theme = useColourScheme() === 'light' ? light : dark;

    const onPress = useCallback(() => {
        ipc.showMediaModal({
            user: props.user!.user.id,
            image: props.media.id,
        })
    }, [ipc, props.user?.user.id]);

    const content = <View style={styles.media}>
        <Image source={{uri: props.media.thumbnailUri}} style={styles.mediaImage} />
        {props.media.type === 'video' &&
            <View style={{
                position: 'absolute',
                right: 1,
                bottom: 22,
                paddingHorizontal: 6,
                paddingVertical: 2,
                backgroundColor: 'rgba(0, 0, 0, 0.7)',
                borderRadius: 4,
            }}>
                <Text style={{ color: 'white', fontSize: 12, fontWeight: '500' }}>
                    {String(Math.floor(props.media.videoDuration / 1000 % 60)).padStart(2, '0')} sec
                </Text>
            </View>
        }
        <Text style={[styles.mediaName, theme.text]} numberOfLines={2}>{props.media.appName}</Text>
    </View>;

    const touchable = <TouchableOpacity onPress={onPress}>
        {content}
    </TouchableOpacity>;

    return touchable;
}

const styles = StyleSheet.create({
    content: {
        paddingBottom: 16,
        paddingLeft: ipc.platform === 'win32' ? 24 : 20,
        paddingRight: ipc.platform === 'win32' ? 10 : 6,
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    media: {
        width: 220,
        marginRight: 14,
        alignItems: 'center',
    },
    mediaImage: {
        width: '100%',
        aspectRatio: 16 / 9,
        borderRadius: 8,
    },
    mediaName: {
        marginTop: 6,
        fontSize: 12,
        textAlign: 'center',
    },
});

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
