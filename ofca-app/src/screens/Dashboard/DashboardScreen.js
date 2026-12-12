import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    Animated,
    Dimensions,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import apiClient from '../../api/client';
import { COLORS, SHADOWS, SPACING, RADIUS, MENU_ITEMS } from '../../theme';

const { width } = Dimensions.get('window');

export default function DashboardScreen({ navigation, route }) {
    const insets = useSafeAreaInsets();
    const { setUserToken } = route.params;
    const [userInfo, setUserInfo] = useState(null);
    const [aCorriger, setACorriger] = useState(0);
    const fadeAnims = useRef(MENU_ITEMS.map(() => new Animated.Value(0))).current;
    const slideAnims = useRef(MENU_ITEMS.map(() => new Animated.Value(20))).current;

    useFocusEffect(
        React.useCallback(() => {
            loadUser();
            animateCards();
            loadValidations();
        }, [])
    );

    // Identifications rejetées par l'admin, à corriger par le contrôleur
    const loadValidations = async () => {
        try {
            const res = await apiClient.get('/identifications', { params: { per_page: 1 } });
            setACorriger(res.data?.counts?.REJETE ?? 0);
        } catch (_) { /* hors ligne sans cache : on garde la dernière valeur */ }
    };

    const loadUser = async () => {
        try {
            const stored = await SecureStore.getItemAsync('userInfo');
            if (stored) setUserInfo(JSON.parse(stored));
        } catch (_) {}
    };

    const animateCards = () => {
        fadeAnims.forEach(a => a.setValue(0));
        slideAnims.forEach(a => a.setValue(20));
        const animations = MENU_ITEMS.map((_, i) =>
            Animated.parallel([
                Animated.timing(fadeAnims[i], {
                    toValue: 1,
                    duration: 350,
                    delay: i * 60,
                    useNativeDriver: true,
                }),
                Animated.timing(slideAnims[i], {
                    toValue: 0,
                    duration: 350,
                    delay: i * 60,
                    useNativeDriver: true,
                }),
            ])
        );
        Animated.stagger(60, animations).start();
    };

    const getGreeting = () => {
        const h = new Date().getHours();
        if (h < 12) return 'Bonjour';
        if (h < 18) return 'Bon après-midi';
        return 'Bonsoir';
    };

    const firstName = userInfo?.name?.split(' ')[0] || 'Contrôleur';

    return (
        <View style={styles.root}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: Math.max(insets.top, SPACING.lg) }]}>
                <View style={styles.headerLeft}>
                    <Text style={styles.greeting}>{getGreeting()},</Text>
                    <Text style={styles.userName}>{firstName} 👋</Text>
                </View>
                <TouchableOpacity
                    style={styles.profileBtn}
                    onPress={() => navigation.navigate('Profile', { setUserToken })}
                >
                    <MaterialCommunityIcons name="account-circle-outline" size={38} color={COLORS.primary} />
                </TouchableOpacity>
            </View>

            {/* Bannière OFCA */}
            <View style={styles.banner}>
                <View style={styles.bannerContent}>
                    <MaterialCommunityIcons name="leaf" size={22} color="#fff" style={{ marginBottom: 4 }} />
                    <Text style={styles.bannerTitle}>OFCA Contrôleur</Text>
                    <Text style={styles.bannerSub}>Système de gestion terrain agricole</Text>
                </View>
                <View style={styles.bannerDecor1} />
                <View style={styles.bannerDecor2} />
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                {aCorriger > 0 && (
                    <TouchableOpacity
                        style={styles.alertCard}
                        activeOpacity={0.8}
                        onPress={() => navigation.navigate('MesIdentifications', { statut: 'REJETE' })}
                    >
                        <View style={styles.alertIcon}>
                            <MaterialCommunityIcons name="alert-circle" size={24} color="#fff" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.alertTitle}>
                                {aCorriger} identification{aCorriger > 1 ? 's' : ''} rejetée{aCorriger > 1 ? 's' : ''}
                            </Text>
                            <Text style={styles.alertText}>Touchez pour voir le motif et corriger</Text>
                        </View>
                        <MaterialCommunityIcons name="chevron-right" size={22} color="#DC2626" />
                    </TouchableOpacity>
                )}

                <Text style={styles.sectionTitle}>Modules</Text>

                {/* Grille 2 colonnes */}
                <View style={styles.grid}>
                    {MENU_ITEMS.map((item, index) => (
                        <Animated.View
                            key={item.route}
                            style={[
                                styles.cardWrapper,
                                {
                                    opacity: fadeAnims[index],
                                    transform: [{ translateY: slideAnims[index] }],
                                },
                            ]}
                        >
                            <TouchableOpacity
                                style={[styles.card, { backgroundColor: item.surface }]}
                                onPress={() => navigation.navigate(item.route, { setUserToken })}
                                activeOpacity={0.75}
                            >
                                <View style={[styles.iconCircle, { backgroundColor: item.color }]}>
                                    <MaterialCommunityIcons
                                        name={item.icon}
                                        size={26}
                                        color="#fff"
                                    />
                                    {item.route === 'MesIdentifications' && aCorriger > 0 && (
                                        <View style={styles.cardBadge}>
                                            <Text style={styles.cardBadgeText}>{aCorriger > 99 ? '99+' : aCorriger}</Text>
                                        </View>
                                    )}
                                </View>
                                <Text style={[styles.cardTitle, { color: item.color }]}>{item.title}</Text>
                                <Text style={styles.cardDesc}>{item.description}</Text>
                                <View style={styles.cardArrow}>
                                    <MaterialCommunityIcons name="chevron-right" size={16} color={item.color} />
                                </View>
                            </TouchableOpacity>
                        </Animated.View>
                    ))}
                </View>
            </ScrollView>
        </View>
    );
}

const CARD_WIDTH = (width - SPACING.lg * 2 - SPACING.md) / 2;

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: SPACING.lg,
        paddingBottom: SPACING.md,
        backgroundColor: COLORS.white,
        borderBottomWidth: 1,
        borderBottomColor: '#f3f4f6',
    },
    headerLeft: {},
    greeting: {
        fontSize: 13,
        color: COLORS.textTertiary,
        fontWeight: '500',
    },
    userName: {
        fontSize: 20,
        fontWeight: '800',
        color: COLORS.textPrimary,
        letterSpacing: -0.3,
    },
    profileBtn: {
        padding: 4,
    },
    banner: {
        backgroundColor: COLORS.primary,
        marginHorizontal: SPACING.lg,
        marginTop: SPACING.lg,
        borderRadius: RADIUS.xl,
        padding: SPACING.xl,
        overflow: 'hidden',
        ...SHADOWS.colored(COLORS.primary),
    },
    bannerContent: {
        zIndex: 2,
    },
    bannerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#fff',
        letterSpacing: -0.3,
    },
    bannerSub: {
        fontSize: 13,
        color: 'rgba(255,255,255,0.8)',
        marginTop: 2,
    },
    bannerDecor1: {
        position: 'absolute',
        right: -20,
        top: -20,
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: 'rgba(255,255,255,0.12)',
    },
    bannerDecor2: {
        position: 'absolute',
        right: 40,
        bottom: -30,
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: 'rgba(255,255,255,0.08)',
    },
    scrollContent: {
        padding: SPACING.lg,
        paddingBottom: 40,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: COLORS.textTertiary,
        marginBottom: SPACING.md,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: SPACING.md,
    },
    cardWrapper: {
        width: CARD_WIDTH,
    },
    card: {
        borderRadius: RADIUS.xl,
        padding: SPACING.lg,
        minHeight: 130,
        ...SHADOWS.small,
        position: 'relative',
    },
    iconCircle: {
        width: 48,
        height: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: SPACING.sm,
    },
    cardTitle: {
        fontSize: 14,
        fontWeight: '800',
        marginBottom: 2,
    },
    cardDesc: {
        fontSize: 11,
        color: COLORS.textTertiary,
        lineHeight: 14,
    },
    cardArrow: {
        position: 'absolute',
        bottom: SPACING.md,
        right: SPACING.md,
    },
    cardBadge: {
        position: 'absolute',
        top: -4,
        right: -6,
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        paddingHorizontal: 5,
        backgroundColor: '#DC2626',
        borderWidth: 2,
        borderColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardBadgeText: {
        color: '#fff',
        fontSize: 10,
        fontWeight: '900',
    },
    alertCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACING.md,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: RADIUS.xl,
        padding: SPACING.lg,
        marginBottom: SPACING.lg,
    },
    alertIcon: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#DC2626',
        alignItems: 'center',
        justifyContent: 'center',
    },
    alertTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#991B1B',
    },
    alertText: {
        fontSize: 12,
        color: '#B91C1C',
        marginTop: 2,
    },
});
