import React, { useState, useEffect, useRef } from "react";
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, SafeAreaView, ActivityIndicator, RefreshControl,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { useUser } from "../context/UserContext";
import { useTheme, THEME_DATA } from "../context/ThemeContext";
import { fetchShopState, purchaseCosmetic, purchaseConsumable } from "../services/api";
import { LinearGradient } from "expo-linear-gradient";
import ScreenHeader from "../components/ScreenHeader";
import IconLabel from "../components/IconLabel";
import { skyGradientFor, mixHex } from "../utils/themePreview";
import { SURFACE } from "../constants/layout";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { CREDITS_ICON } from "../constants/currency";
import onboardingRefs from "../utils/onboardingRefs";

const CONSUMABLES = [
  {
    id:          "streak_rescue",
    label:       "Streak Rescue",
    description: "Revives a broken streak to 1. Complete a session within 24h or it resets.",
    price:       550,
    icon:        "medkit-outline",
  },
];

// color is derived from THEME_DATA at render time so it never drifts out of sync
const THEMES = [
  { id: "default",  label: "Classic",  type: "free"                  },
  { id: "cobalt",   label: "Cobalt",   type: "credits", price:  4500 },
  { id: "amber",    label: "Amber",    type: "credits", price:  4500 },
  { id: "crimson",  label: "Crimson",  type: "credits", price:  6000 },
  { id: "violet",   label: "Violet",   type: "credits", price:  7500 },
  { id: "jade",     label: "Jade",     type: "credits", price:  9000 },
  { id: "neon",     label: "Neon",     type: "credits", price:  6000 },
  { id: "arctic",   label: "Arctic",   type: "credits", price:  6000 },
  { id: "solar",    label: "Solar",    type: "credits", price:  7500 },
  { id: "nebula",   label: "Nebula",   type: "credits", price:  9000 },
  { id: "obsidian", label: "Obsidian", type: "credits", price:  9000 },
  { id: "ember",    label: "Ember",    type: "credits", price: 10500 },
];

function isUnlocked(item, owned) {
  if (item.type === "free") return true;
  return owned.includes(item.id);
}

export default function ShopScreen() {
  const { user, fetchUser, refreshToken } = useUser();
  const { activeTheme, setActiveTheme, previewTheme, accentColor } = useTheme();

  const [owned,            setOwned]            = useState([]);
  const [buying,           setBuying]           = useState(null);
  const [buyingConsumable, setBuyingConsumable] = useState(null);
  const [feedback,         setFeedback]         = useState(null);
  const [loading,          setLoading]          = useState(true);
  const [fetchError,       setFetchError]       = useState(false);
  const [retryKey,         setRetryKey]         = useState(0);
  const [previewId,        setPreviewId]        = useState(null);
  const [refreshing,       setRefreshing]       = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshToken();
    await Promise.all([fetchUser(), fetchShopState().then(res => {
      setOwned(res.data?.owned ?? []);
    }).catch(() => {})]);
    setRefreshing(false);
  };

  // Tracks the real applied theme so previews can revert correctly
  const realThemeRef   = useRef(activeTheme);
  const previewTimer   = useRef(null);

  // Keep realThemeRef synced whenever the user isn't previewing
  useEffect(() => {
    if (!previewId) realThemeRef.current = activeTheme;
  }, [activeTheme, previewId]);

  const credits = user?.system_credits ?? 0;

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    setFetchError(false);
    refreshToken()
      .then(fetchShopState)
      .then(res => {
        const ownedList = res.data?.owned ?? [];
        setOwned(ownedList);
        // Fix stale theme from a previous account (e.g. sandbox cache)
        const freeIds = THEMES.filter(theme => theme.type === "free").map(theme => theme.id);
        if (!freeIds.includes(activeTheme) && !ownedList.includes(activeTheme)) {
          setActiveTheme("default");
        }
      })
      .catch(() => setFetchError(true))
      .finally(() => setLoading(false));
  }, [user?.id, retryKey, refreshToken]);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 2500);
    return () => clearTimeout(timer);
  }, [feedback]);

  const handleBuyTheme = async (item) => {
    if (buying || credits < item.price) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setBuying(item.id);
    try {
      await refreshToken();
      await purchaseCosmetic(item.id);
      setOwned(prev => [...prev, item.id]);
      fetchUser();
      setFeedback({ ok: true, msg: `${item.label} unlocked!` });
      setActiveTheme(item.id);
    } catch (error) {
      const code = error.response?.data?.error;
      const msg =
        code === "INSUFFICIENT_CREDITS" ? "Not enough credits" :
        code === "ALREADY_OWNED"        ? "Already owned" :
        code === "COSMETIC_NOT_FOUND"   ? "Item not found" :
        code === "TOO_MANY_REQUESTS"    ? "Slow down — try again shortly" :
        code === "UNAUTHORIZED"         ? "Session expired — please restart the app" :
        code === "INVALID_TOKEN"        ? "Session expired — please restart the app" :
        code ? `Error: ${code}` : "Purchase failed — check your connection";
      setFeedback({ ok: false, msg });
    } finally { setBuying(null); }
  };

  const handleApplyTheme = (id) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Cancel any active preview first
    if (previewTimer.current) clearTimeout(previewTimer.current);
    setPreviewId(null);
    realThemeRef.current = id;
    setActiveTheme(id);
    setFeedback({ ok: true, msg: "Theme applied" });
  };

  const handleBuyConsumable = async (item) => {
    const streakActive = (user?.streak ?? 0) > 0;
    if (buyingConsumable || credits < item.price) return;
    if (item.id === "streak_rescue" && streakActive) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setBuyingConsumable(item.id);
    try {
      await refreshToken();
      await purchaseConsumable(item.id);
      fetchUser();

      if (item.id === "streak_rescue") {
        setFeedback({ ok: true, msg: "Streak restored to 1 — complete a session within 24h to keep it" });
      } else {
        setFeedback({ ok: true, msg: `${item.label} activated` });
      }
    } catch (purchaseError) {
      const errorCode = purchaseError.response?.data?.error;
      const errorMsg =
        errorCode === "INSUFFICIENT_CREDITS" ? "Not enough credits" :
        errorCode === "STREAK_NOT_BROKEN"    ? "Your streak is still active — no rescue needed" :
        errorCode === "TOO_MANY_REQUESTS"    ? "Slow down — try again shortly" :
        errorCode === "UNAUTHORIZED"         ? "Session expired — please restart the app" :
        errorCode === "INVALID_TOKEN"        ? "Session expired — please restart the app" :
        errorCode ? `Error: ${errorCode}` : "Purchase failed — check your connection";
      setFeedback({ ok: false, msg: errorMsg });
    } finally { setBuyingConsumable(null); }
  };

  const previewLocked = useRef(false);

  const handlePreview = (item) => {
    if (previewLocked.current) return;
    previewLocked.current = true;
    setTimeout(() => { previewLocked.current = false; }, 600);

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (previewTimer.current) clearTimeout(previewTimer.current);

    // Tapping the active preview cancels it
    if (previewId === item.id) {
      setPreviewId(null);
      previewTheme(realThemeRef.current);
      return;
    }

    // Capture real theme now before anything changes
    const realTheme = realThemeRef.current;
    setPreviewId(item.id);
    previewTheme(item.id);
    previewTimer.current = setTimeout(() => {
      setPreviewId(null);
      previewTheme(realTheme);
    }, 10000);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <ActivityIndicator color={accentColor} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  if (fetchError) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.errorState}>
          <Ionicons name="storefront-outline" size={32} color="rgba(255,255,255,0.2)" style={styles.errorIcon} />
          <Text style={styles.errorText}>Couldn't load the shop</Text>
          <Text style={styles.errorSub}>Check your connection and try again</Text>
          <TouchableOpacity
            style={[styles.retryBtn, { borderColor: accentColor + "55" }]}
            onPress={() => setRetryKey(previousKey => previousKey + 1)}
          >
            <Text style={[styles.retryTxt, { color: accentColor }]}>Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>

      <ScreenHeader title="Shop">
        <Text style={styles.credits} accessibilityLabel={`${credits.toLocaleString()} Credits`}>
          {CREDITS_ICON} {credits.toLocaleString()}
        </Text>
      </ScreenHeader>

      {/* Preview banner */}
      {previewId && (
        <View style={styles.previewBanner}>
          <Text style={[styles.previewBannerText, { color: accentColor }]}>
            Previewing — tap again to exit
          </Text>
        </View>
      )}

      {/* Feedback toast */}
      {feedback && !previewId && (
        <View style={[styles.toast, { borderColor: feedback.ok ? accentColor + "66" : "#ef444466" }]}>
          <Text style={[styles.toastTxt, { color: feedback.ok ? accentColor : "#ef4444" }]}>
            {feedback.msg}
          </Text>
        </View>
      )}

      <ScrollView
        ref={onboardingRefs.shopContent}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accentColor} />}
      >

        {/* ── THEMES ──────────────────────────────────────────────────────── */}
        <IconLabel icon="color-palette-outline" textStyle={styles.sectionLabel}>THEMES</IconLabel>
        <View style={styles.themeGrid}>
          {THEMES.map(item => {
            const themeData  = THEME_DATA[item.id] ?? THEME_DATA.default;
            const themeColor = themeData.accent;
            const unlocked   = isUnlocked(item, owned);
            const active     = activeTheme === item.id;
            const canBuy     = item.price && !unlocked && credits >= item.price;
            const isBuying   = buying === item.id;

            return (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.themeCard,
                  { backgroundColor: themeColor + "26", borderColor: themeColor + "55" },
                  (active && !previewId) && { borderColor: themeColor, borderWidth: 2 },
                  previewId === item.id   && { borderColor: themeColor, borderWidth: 2 },
                ]}
                onPress={() => {
                  if (unlocked) handleApplyTheme(item.id);
                  else if (canBuy) handleBuyTheme(item);
                  else handlePreview(item);
                }}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={
                  unlocked
                    ? (active ? `${item.label} theme, currently active` : `Apply ${item.label} theme`)
                    : `${item.label} theme, ${item.price} Credits${canBuy ? "" : ", not enough credits"}`
                }
              >
                {/* A small sky in the theme's own colors, so you see what you'd get. */}
                <View style={styles.sky}>
                  <LinearGradient colors={skyGradientFor(themeData)} style={StyleSheet.absoluteFill} />
                  <View style={[styles.skyDisc, { backgroundColor: mixHex(themeColor, "#ffffff", 0.75) }]} />
                  <View style={styles.skyStrip}>
                    <View style={[styles.skyStripBar, { backgroundColor: themeColor }]} />
                  </View>
                  {active && !previewId && <Ionicons name="checkmark-circle" size={20} color={themeColor} style={styles.skyBadge} />}
                  {previewId === item.id && <Ionicons name="eye" size={18} color={themeColor} style={styles.skyBadge} />}
                  {!unlocked && !canBuy && previewId !== item.id && (
                    <Ionicons name="lock-closed" size={14} color="rgba(255,255,255,0.75)" style={styles.skyBadge} />
                  )}
                </View>

                <View style={styles.themeInfo}>
                  <Text style={[styles.themeLabel, active && { color: themeColor }]} numberOfLines={1}>
                    {item.label}
                  </Text>

                  {/* Price or status */}
                  {previewId === item.id ? (
                    <Text style={[styles.themePrice, { color: themeColor }]}>Preview</Text>
                  ) : !unlocked && item.price ? (
                    <Text style={[styles.themePrice, canBuy && { color: themeColor }]}>
                      {isBuying ? "···" : canBuy ? `BUY · ${CREDITS_ICON} ${item.price}` : `${CREDITS_ICON} ${item.price}`}
                    </Text>
                  ) : unlocked && active ? (
                    <Text style={[styles.themePrice, { color: themeColor }]}>Active</Text>
                  ) : (
                    <Text style={styles.themePrice}>Apply</Text>
                  )}

                  {/* How far off a theme is, not just a price that reads as out of reach. */}
                  {!unlocked && item.price && !canBuy && (
                    <>
                      <View style={styles.miniTrack}>
                        <View style={[styles.miniFill, { width: `${Math.max(2, Math.min(100, Math.round((100 * credits) / item.price)))}%` }]} />
                      </View>
                      <Text style={styles.togo}>{(item.price - credits).toLocaleString()} to go</Text>
                    </>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── CONSUMABLES ─────────────────────────────────────────────────── */}
        <IconLabel icon="flask-outline" textStyle={styles.sectionLabel}>CONSUMABLES</IconLabel>

        {/* Streak shield passive status — earned at 30-day milestone, not purchasable */}
        <View style={[
          styles.shieldStatus,
          user?.streak_shield
            ? { borderColor: "#3b82f655", backgroundColor: "rgba(59,130,246,0.06)" }
            : { borderColor: "rgba(255,255,255,0.07)", backgroundColor: "rgba(0,0,0,0.25)" },
        ]}>
          <Ionicons
            name={user?.streak_shield ? "shield-checkmark" : "shield-outline"}
            size={18}
            color={user?.streak_shield ? "#3b82f6" : "rgba(255,255,255,0.2)"}
            style={styles.shieldIcon}
          />
          <View style={styles.shieldInfo}>
            <Text style={[styles.shieldLabel, user?.streak_shield && { color: "#3b82f6" }]}>
              Streak Shield {user?.streak_shield ? "ACTIVE" : "INACTIVE"}
            </Text>
            <Text style={styles.shieldDesc}>
              {user?.streak_shield
                ? "Your next missed day will be absorbed automatically — your streak count is protected."
                : "Earned at 30-day milestone. Passively absorbs one missed day before your streak resets."}
            </Text>
          </View>
        </View>
        {CONSUMABLES.map(item => {
          const streakIsActive = (user?.streak ?? 0) > 0;
          const unavailable    = item.id === "streak_rescue" && streakIsActive;
          const canAfford      = credits >= item.price && !unavailable;
          const isPurchasing   = buyingConsumable === item.id;

          return (
            <View key={item.id} style={styles.consumableCard}>
              <View style={styles.consumableLeft}>
                <Ionicons name={/** @type {import("../types").IoniconName} */ (item.icon)} size={20} color="rgba(255,255,255,0.5)" style={styles.consumableIcon} />
                <View style={styles.consumableInfo}>
                  <Text style={styles.consumableLabel}>{item.label}</Text>
                  <Text style={styles.consumableDesc}>{item.description}</Text>
                </View>
              </View>
              <TouchableOpacity
                style={[
                  styles.consumableBtn,
                  canAfford && !isPurchasing && { borderColor: accentColor + "88" },
                  !canAfford && styles.consumableBtnDisabled,
                ]}
                onPress={() => handleBuyConsumable(item)}
                disabled={!canAfford || !!isPurchasing}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={unavailable ? `${item.label}, streak already active` : `Buy ${item.label} for ${item.price} Credits`}
              >
                <Text style={[
                  styles.consumableBtnTxt,
                  canAfford && { color: accentColor },
                  !canAfford && styles.consumableBtnTxtDisabled,
                ]}>
                  {isPurchasing ? "···" : unavailable ? "Not needed" : `${CREDITS_ICON} ${item.price}`}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  credits: { color: COLORS.gold, fontSize: 14, fontFamily: FONTS.semiBold, flexShrink: 0 },

  previewBanner: {
    marginHorizontal: 16, marginTop: 8,
    paddingHorizontal: 14, paddingVertical: 8,
    backgroundColor: "rgba(5,8,15,0.85)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.1)",
    borderRadius: 8, alignItems: "center",
  },
  previewBannerText: { fontSize: 12, fontFamily: FONTS.semiBold, letterSpacing: 0.5 },

  toast: {
    marginHorizontal: 16, marginTop: 8,
    paddingHorizontal: 14, paddingVertical: 8,
    backgroundColor: "rgba(5,8,15,0.85)",
    borderWidth: 1, borderRadius: 8,
  },
  toastTxt: { fontSize: 13, fontFamily: FONTS.semiBold, textAlign: "center" },

  tabs: {
    flexDirection: "row",
    backgroundColor: "rgba(5,8,15,0.6)",
    borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.07)",
  },
  tab: {
    flex: 1, paddingVertical: 12, alignItems: "center",
    borderBottomWidth: 2, borderBottomColor: "transparent",
  },
  tabTxt: { color: "rgba(255,255,255,0.55)", fontSize: 11, fontFamily: FONTS.bold, letterSpacing: 1 },

  scroll:  { flex: 1 },
  content: { padding: 16, paddingBottom: 40, gap: 12 },

  sectionLabel: {
    color:         "rgba(255,255,255,0.55)",
    fontSize:      11,
    fontFamily:    FONTS.bold,
    letterSpacing: 2,
    marginTop:     4,
    marginBottom:  2,
  },

  // Shield status
  shieldStatus: {
    flexDirection:   "row",
    alignItems:      "flex-start",
    borderWidth:     1,
    borderRadius:    12,
    padding:         14,
    gap:             12,
  },
  shieldIcon: {
    width:      24,
    textAlign:  "center",
    marginTop:  1,
  },
  shieldInfo:  { flex: 1, gap: 3 },
  shieldLabel: {
    color:         "rgba(255,255,255,0.6)",
    fontSize:      12,
    fontFamily:    FONTS.bold,
    letterSpacing: 1,
  },
  shieldDesc: {
    color:      "rgba(255,255,255,0.55)",
    fontSize:   11,
    fontFamily: FONTS.regular,
    lineHeight: 16,
  },

  // Consumables
  consumableCard: {
    flexDirection:  "row",
    alignItems:     "center",
    justifyContent: "space-between",
    backgroundColor: SURFACE.card,
    borderWidth:    1,
    borderColor:    "rgba(255,255,255,0.07)",
    borderRadius:   12,
    padding:        14,
    gap:            12,
  },
  consumableLeft: {
    flexDirection: "row",
    alignItems:    "center",
    gap:           12,
    flex:          1,
  },
  consumableIcon: {
    width:      24,
    textAlign:  "center",
  },
  consumableInfo:  { flex: 1 },
  consumableLabel: { color: "#f8fafc", fontSize: 13, fontFamily: FONTS.semiBold, marginBottom: 2 },
  consumableDesc:  { color: "rgba(255,255,255,0.55)", fontSize: 11, fontFamily: FONTS.regular, lineHeight: 16 },
  consumableBtn: {
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.15)",
    borderRadius:      8,
    paddingHorizontal: 12,
    paddingVertical:   8,
  },
  consumableBtnDisabled: { opacity: 0.4 },
  consumableBtnTxt:      { color: "rgba(255,255,255,0.55)", fontSize: 12, fontFamily: FONTS.bold },
  consumableBtnTxtDisabled: { color: "rgba(255,255,255,0.4)" },

  // Themes
  themeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  themeCard: {
    width:           "31%",
    backgroundColor: "rgba(0,0,0,0.45)",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.07)",
    borderRadius:    14,
    overflow:        "hidden",
  },

  // The sky preview: gradient underneath, a sun or moon disc, and a small strip that
  // stands in for a card so the accent shows.
  sky: { width: "100%", height: 76 },
  skyDisc: {
    position:     "absolute",
    top:          10,
    right:        12,
    width:        20,
    height:       20,
    borderRadius: 10,
    opacity:      0.95,
  },
  skyStrip: {
    position:        "absolute",
    left:            8,
    right:           8,
    bottom:          7,
    height:          14,
    borderRadius:    5,
    backgroundColor: "rgba(8,16,28,0.6)",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.12)",
    justifyContent:  "center",
  },
  skyStripBar: { width: "46%", height: 3, marginLeft: 6, borderRadius: 2 },
  skyBadge:    { position: "absolute", top: 7, left: 8 },

  themeInfo: { paddingHorizontal: 8, paddingTop: 7, paddingBottom: 9, gap: 3 },

  miniTrack: { height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.1)", overflow: "hidden", marginTop: 2 },
  miniFill:  { height: "100%", backgroundColor: COLORS.gold },
  togo:      { color: "rgba(255,255,255,0.6)", fontSize: 10, fontFamily: FONTS.regular },
  lockOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center", justifyContent: "center",
  },
  lockIcon:   { color: "#fff", fontSize: 9, fontFamily: FONTS.bold, letterSpacing: 1 },
  themeLabel: { color: "#f8fafc", fontSize: 12, fontFamily: FONTS.semiBold },
  themePrice: { color: "rgba(255,255,255,0.6)", fontSize: 11, fontFamily: FONTS.monoBold },

  // Upgrade
  upgradeCard: {
    backgroundColor: "rgba(0,0,0,0.40)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    borderRadius: 14,
    padding: 16, gap: 10,
  },
  upgradeHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  upgradeTier:   { fontSize: 16, fontFamily: FONTS.bold, letterSpacing: 1.5 },
  upgradePrice:  { fontSize: 14, fontFamily: FONTS.semiBold },
  perkRow:       { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  perkDot:       { fontSize: 8, paddingTop: 4 },
  perkTxt:       { color: "rgba(255,255,255,0.55)", fontSize: 13, fontFamily: FONTS.regular, flex: 1, lineHeight: 18 },
  upgradeBtn: {
    borderRadius: 8, paddingVertical: 12, alignItems: "center", marginTop: 4,
  },
  upgradeBtnTxt: { color: "#030712", fontFamily: FONTS.bold, fontSize: 12, letterSpacing: 0.5 },

  maxed:      { alignItems: "center", paddingVertical: 48, gap: 10 },
  maxedIcon:  { fontSize: 36 },
  maxedTitle: { color: "#f8fafc", fontSize: 20, fontFamily: FONTS.bold },
  maxedSub:   { color: "rgba(255,255,255,0.55)", fontSize: 14, fontFamily: FONTS.regular },

  errorState: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 32 },
  errorIcon:  { fontSize: 32, color: "rgba(255,255,255,0.2)", marginBottom: 4 },
  errorText:  { color: "#f8fafc", fontSize: 16, fontFamily: FONTS.bold },
  errorSub:   { color: "rgba(255,255,255,0.55)", fontSize: 13, fontFamily: FONTS.regular, textAlign: "center" },
  retryBtn:   { marginTop: 12, borderWidth: 1, borderRadius: 8, paddingHorizontal: 24, paddingVertical: 10 },
  retryTxt:   { fontSize: 14, fontFamily: FONTS.semiBold },
});
