import { useScale } from "@/hooks/useScale";
import { Camera, CameraView } from "expo-camera";
import { LinearGradient } from "expo-linear-gradient";
import React, { FC, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import PageHeader from "../../components/PageHeader";
import {
  extractLandmarks,
  initHandTracking,
  sendToHands,
} from "../../utils/handTracking";
import { loadModel } from "../../utils/loadModel";

const GRADIENT_START = "#00C4CC";
const GRADIENT_MID = "#438c8cff";
const GRADIENT_END = "#008080";
const CARD_BG = "#FFFFFF";
const ICON_BOX_BG = "rgba(0, 196, 204, 0.1)";

interface GestureItem {
  iconName: string;
  title: string;
  subtitle: string;
}

const GestureMode: FC = () => {
  const [isDetecting, setIsDetecting] = useState<boolean>(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [isLoadingModel, setIsLoadingModel] = useState<boolean>(false);
  const [model, setModel] = useState<any>(null);
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [currentGesture, setCurrentGesture] = useState<string>("None");
  const [statusText, setStatusText] = useState<string>(
    "Stand in view of the camera",
  );
  const [cameraType, setCameraType] = useState<"front" | "back">("front");
  const [errorText, setErrorText] = useState<string | null>(null);
  const cameraRef = useRef<React.ComponentRef<typeof CameraView> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { sText, sIcon, isLarge } = useScale();

  const GESTURE_LIST: GestureItem[] = [
    { iconName: "swipe-up", title: "Swipe Up", subtitle: "Turn on all lights" },
    {
      iconName: "swipe-down",
      title: "Swipe Down",
      subtitle: "Turn off all lights",
    },
    {
      iconName: "swipe-right",
      title: "Swipe Right",
      subtitle: "Increase fan speed",
    },
    {
      iconName: "swipe-left",
      title: "Swipe Left",
      subtitle: "Decrease fan speed",
    },
    {
      iconName: "autorenew",
      title: "Circle Clockwise",
      subtitle: "Close the Door",
    },
    {
      iconName: "sync",
      title: "Circle Anti-Clockwise",
      subtitle: "Open the Door",
    },
  ];

  const GESTURE_LABELS = GESTURE_LIST.map((gesture) => gesture.title);

  const requestCameraPermission = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setHasPermission(status === "granted");
  };

  const loadGestureModel = async () => {
    setIsLoadingModel(true);
    setErrorText(null);
    const loaded = await loadModel();

    if (loaded) {
      setModel(loaded);
      setStatusText("Gesture model ready");
    } else {
      setErrorText("Unable to load gesture model");
      setStatusText("Model failed to load");
    }

    setIsLoadingModel(false);
  };

  const handleHandsResults = async (results: any) => {
    const landmarks = extractLandmarks(results);
    if (!landmarks || !model) {
      setCurrentGesture("No hand");
      setStatusText("Waiting for a hand in view");
      return;
    }

    try {
      const outputs = await model.run([landmarks.buffer]);
      const scores = new Float32Array(outputs[0]);
      const bestIndex = scores.reduce(
        (best, value, index) => (value > scores[best] ? index : best),
        0,
      );
      const label = GESTURE_LABELS[bestIndex] || "Unknown gesture";

      setCurrentGesture(label);
      setStatusText("Gesture detected");
    } catch (error) {
      console.log("Gesture inference error:", error);
      setErrorText("Gesture inference failed");
      setCurrentGesture("Unknown");
    }
  };

  const captureFrame = async () => {
    if (!cameraRef.current || !cameraReady) return;

    try {
      const photo = await cameraRef.current.takePictureAsync({
        base64: true,
        quality: 0.4,
        skipProcessing: true,
      });
      const image = new Image();
      image.src = photo.uri;
      image.onload = async () => {
        const result = await sendToHands(image);
        handleHandsResults(result);
      };
      image.onerror = () => {
        setErrorText("Unable to capture camera image for processing");
      };
    } catch (error) {
      console.log("Camera capture error:", error);
      setErrorText("Unable to capture camera frame");
    }
  };

  const startDetection = () => {
    if (intervalRef.current != null) return;
    intervalRef.current = setInterval(() => {
      captureFrame();
    }, 500);
  };

  const stopDetection = () => {
    if (intervalRef.current != null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    (async () => {
      await initHandTracking();
    })();

    return () => stopDetection();
  }, []);

  useEffect(() => {
    if (isDetecting) {
      if (!model) {
        loadGestureModel();
      }
      startDetection();
      setStatusText("Detection started");
    } else {
      stopDetection();
      setStatusText("Detection stopped");
      setCurrentGesture("None");
    }
  }, [isDetecting, model]);

  const toggleCameraType = () => {
    setCameraType((current) => (current === "front" ? "back" : "front"));
  };

  const cameraStatus =
    hasPermission === null
      ? "Requesting camera permission..."
      : hasPermission === false
        ? "Camera permission denied"
        : "Camera ready";

  return (
    <View style={styles.container}>
      <PageHeader
        icon={<Ionicons name="hand-left" size={sIcon(30)} color="#fff" />}
        title="Gesture Mode"
        subtitle="Control your home with intuitive hand gestures"
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContentContainer}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={[GRADIENT_START, GRADIENT_MID, GRADIENT_END]}
          style={styles.cameraBorder}
        >
          <View style={[styles.cameraBox, { height: isLarge ? 320 : 280 }]}>
            {hasPermission === null ? (
              <ActivityIndicator size="large" color={GRADIENT_START} />
            ) : hasPermission === false ? (
              <Text style={[styles.cameraText, { fontSize: sText(16) }]}>
                Camera access denied
              </Text>
            ) : (
              <CameraView
                ref={cameraRef}
                style={styles.cameraPreview}
                facing={cameraType}
                onCameraReady={() => setCameraReady(true)}
              />
            )}

            <View style={styles.cameraOverlay}>
              <Text style={[styles.overlayText, { fontSize: sText(14) }]}>
                {cameraStatus}
              </Text>
              <Text style={[styles.overlayText, { fontSize: sText(12) }]}>
                {statusText}
              </Text>
            </View>
          </View>
        </LinearGradient>

        <TouchableOpacity
          onPress={() => setIsDetecting((prev) => !prev)}
          style={styles.startButtonContainer}
          activeOpacity={0.8}
        >
          <LinearGradient
            colors={
              isDetecting
                ? ["#4CAF50", "#388E3C"]
                : [GRADIENT_START, GRADIENT_MID, GRADIENT_END]
            }
            style={[styles.startButton, { padding: isLarge ? 20 : 16 }]}
          >
            <Ionicons name="hand-left" size={sIcon(18)} color="#fff" />
            <Text style={[styles.startButtonText, { fontSize: sText(16) }]}>
              {isDetecting ? "Stop Detection" : "Start Gesture Control"}
            </Text>
          </LinearGradient>
        </TouchableOpacity>

        <View style={styles.statsWrapper}>
          <LinearGradient
            colors={[GRADIENT_START, GRADIENT_MID, GRADIENT_END]}
            style={styles.statCardGradient}
          >
            <View style={styles.statCardInner}>
              <Ionicons
                name="hand-left"
                size={sIcon(22)}
                color={GRADIENT_START}
              />
              <Text style={[styles.statNumber, { fontSize: sText(22) }]}>
                {isDetecting ? "1" : "0"}
              </Text>
              <Text style={[styles.statLabel, { fontSize: sText(14) }]}>
                Detected
              </Text>
            </View>
          </LinearGradient>

          <LinearGradient
            colors={[GRADIENT_START, GRADIENT_MID, GRADIENT_END]}
            style={styles.statCardGradient}
          >
            <View style={styles.statCardInner}>
              <Ionicons name="flash" size={sIcon(22)} color={GRADIENT_START} />
              <Text style={[styles.statNumber, { fontSize: sText(22) }]}>
                {GESTURE_LIST.length}
              </Text>
              <Text style={[styles.statLabel, { fontSize: sText(14) }]}>
                Gestures
              </Text>
            </View>
          </LinearGradient>
        </View>

        <View style={styles.gestureInfoCard}>
          <Text style={[styles.gestureInfoTitle, { fontSize: sText(18) }]}>
            Current gesture
          </Text>
          <Text style={[styles.gestureInfoValue, { fontSize: sText(16) }]}>
            {currentGesture}
          </Text>
          {errorText ? (
            <Text style={[styles.errorText, { fontSize: sText(12) }]}>
              {errorText}
            </Text>
          ) : null}
          <TouchableOpacity
            onPress={toggleCameraType}
            style={styles.switchCameraButton}
          >
            <Text style={[styles.switchCameraText, { fontSize: sText(14) }]}>
              {cameraType === "front" ? "Use Rear Camera" : "Use Front Camera"}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.sectionTitle, { fontSize: sText(22) }]}>
          Available Gestures
        </Text>
        <Text style={[styles.sectionSubtitle, { fontSize: sText(16) }]}>
          Supported hand gestures for device control
        </Text>

        {GESTURE_LIST.map((gesture, index) => (
          <LinearGradient
            key={index}
            colors={[GRADIENT_START, GRADIENT_MID, GRADIENT_END]}
            style={styles.gestureCardBorder}
          >
            <View style={styles.gestureCardInner}>
              <View
                style={[
                  styles.iconBox,
                  {
                    width: sIcon(58),
                    height: sIcon(58),
                    borderRadius: sIcon(12),
                  },
                ]}
              >
                <MaterialIcons
                  name={gesture.iconName as any}
                  size={sIcon(32)}
                  color={GRADIENT_START}
                />
              </View>
              <View style={styles.textBox}>
                <Text style={[styles.gestureTitle, { fontSize: sText(16) }]}>
                  {gesture.title}
                </Text>
                <Text style={[styles.gestureSubtitle, { fontSize: sText(14) }]}>
                  {gesture.subtitle}
                </Text>
              </View>
            </View>
          </LinearGradient>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8f9fa" },
  scroll: { flex: 1 },
  scrollContentContainer: { paddingHorizontal: 20, paddingBottom: 60 },
  cameraBorder: { borderRadius: 20, padding: 2, marginTop: 20, elevation: 4 },
  cameraBox: {
    backgroundColor: CARD_BG,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  cameraText: { marginTop: 10, color: "#666" },
  startButtonContainer: { borderRadius: 14, overflow: "hidden", marginTop: 20 },
  startButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  startButtonText: { color: "#fff", fontWeight: "600", marginLeft: 10 },
  statsWrapper: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 25,
  },
  statCardGradient: {
    width: "48%",
    borderRadius: 16,
    padding: 2,
    elevation: 3,
  },
  statCardInner: {
    backgroundColor: CARD_BG,
    borderRadius: 14,
    padding: 18,
    alignItems: "center",
  },
  statNumber: { fontWeight: "bold", marginTop: 8, color: "#0c5c57ff" },
  statLabel: { color: "#666" },
  sectionTitle: { fontWeight: "700", marginTop: 30, color: "#0c5c57ff" },
  sectionSubtitle: { color: "#666", marginBottom: 15, marginTop: 5 },
  gestureCardBorder: {
    padding: 2,
    borderRadius: 16,
    marginBottom: 12,
    elevation: 2,
  },
  gestureCardInner: {
    backgroundColor: CARD_BG,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
  },
  iconBox: {
    backgroundColor: ICON_BOX_BG,
    marginRight: 15,
    justifyContent: "center",
    alignItems: "center",
  },
  textBox: { flex: 1 },
  gestureTitle: { fontWeight: "600", color: "#0c5c57ff" },
  gestureSubtitle: { color: "#666", marginTop: 3 },
  cameraPreview: { width: "100%", height: "100%", borderRadius: 18 },
  cameraOverlay: {
    position: "absolute",
    bottom: 14,
    left: 14,
    right: 14,
    backgroundColor: "rgba(0, 0, 0, 0.35)",
    borderRadius: 14,
    padding: 10,
  },
  overlayText: { color: "#fff", textAlign: "center" },
  gestureInfoCard: {
    backgroundColor: CARD_BG,
    borderRadius: 16,
    padding: 18,
    marginTop: 20,
    elevation: 2,
  },
  gestureInfoTitle: { color: "#0c5c57ff", fontWeight: "700" },
  gestureInfoValue: { color: "#325a5a", marginTop: 8, fontWeight: "700" },
  switchCameraButton: {
    marginTop: 12,
    alignSelf: "flex-start",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "#e0f7f7",
  },
  switchCameraText: { color: GRADIENT_START, fontWeight: "600" },
  errorText: { color: "#d32f2f", marginTop: 8 },
});

export default GestureMode;
