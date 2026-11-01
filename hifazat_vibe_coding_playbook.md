# Hifazat — Vibe Coding Implementation & Testing Guide

This guide provides a structured, step-by-step sequence of prompts to vibe code **Hifazat** using AI assistants (e.g., Cursor, Claude, ChatGPT, or v0). Follow these prompts sequentially to systematically build, connect, and test each component of the application.

---

## Technical Stack Recommendation
* **Framework:** React Native (Expo with **Development Builds** / Prebuild for native modules)
* **Language:** JavaScript
* **State & Persistence:** React Context API + `@react-native-async-storage/async-storage`
* **Sensors & Location:** `react-native-sensors`, `expo-location` or `@react-native-community/geolocation`
* **Communication:** `expo-sms` / `react-native-sms` & `react-native-immediate-phone-call` or Linking API

---

## Step-by-Step Prompting Sequence

### Phase 1: Project Setup & Modern UI Dashboard

#### Prompt 1.1: Project Scaffold & Primary Screens
> **Prompt:**  
> "Act as a Senior React Native / Expo Developer. I am building a personal safety app named 'Hifazat' targeting Android.  
> Please write a clean, modern UI architecture in React Native (TypeScript) using Expo Router or React Navigation.  
> Build two primary screens:
> 1. **Home Screen / Dashboard:** Displays a big status indicator showing 'Hifazat Active (Monitoring)', a quick toggle to activate/deactivate monitoring, a 'Test Emergency Alert' button, and a quick list of primary contacts.
> 2. **Emergency Contacts Screen:** Allows adding, viewing, and removing up to 3 primary emergency contacts (Name and Phone Number). Use `AsyncStorage` to persist these contacts locally.  
> 
> Keep the styling dark-themed, clean, urgent, and accessible with modern Tailwind/NativeWind or StyleSheet styling."

---

### Phase 2: Contact Management & Local Storage Logic

#### Prompt 2.1: Local Persistence & Phone Number Validation
> **Prompt:**  
> "Now let's implement the complete storage logic for Emergency Contacts in `Hifazat`.  
> Create a React Context (`EmergencyContext`) that:
> 1. Stores an array of up to 3 contacts: `{ id: string, name: string, phone: string, isPrimary: boolean }`.
> 2. Implements functions: `addContact`, `removeContact`, `setPrimaryContact`, and `getPrimaryContacts`.
> 3. Validates phone numbers to ensure they match valid Pakistani cellular formats (e.g., `03XXXXXXXXX` or `+923XXXXXXXXX`).
> 4. Persists data securely to `@react-native-async-storage/async-storage`.  
> 
> Provide full TypeScript code for `EmergencyContext.tsx` and integrate it with the Contacts Management screen."

---

### Phase 3: Hardware Sensor Integration (Shake & Gesture Detection)

#### Prompt 3.1: Accelerometer Listener & Shake Math
> **Prompt:**  
> "We need to detect physical gestures when the app is open or active.  
> Implement a custom React hook `useShakeDetector.ts` using `expo-sensors` (Accelerometer).  
> The hook should:
> 1. Listen to accelerometer $x, y, z$ data.
> 2. Calculate g-force acceleration magnitude: $A = \sqrt{x^2 + y^2 + z^2}$.
> 3. Detect when g-force exceeds a configurable threshold (e.g., $1.78\text{ g}$) continuously or repeatedly over a 2–3 second window to distinguish intentional emergency shaking from normal walking.
> 4. Trigger an `onShakeDetected` callback function when the gesture is confirmed.
> 5. Provide a sensitivity setting toggle (Low, Medium, High).
> 
> Give me the complete hook code with proper cleanup on unmount."

---

### Phase 4: GPS Location & Offline Communication Dispatch

#### Prompt 4.1: Geolocation Acquisition & Offline SMS / Call Protocol
> **Prompt:**  
> "Now build the core emergency protocol function `triggerEmergencyAlert()`.  
> When invoked, it must perform the following actions sequentially:
> 1. Request fine location permissions (`expo-location`).
> 2. Get high-accuracy GPS coordinates (Latitude, Longitude).
> 3. Format an SMS message:  
>    `"EMERGENCY ALERT! I need urgent help. My current location: https://maps.google.com/?q={latitude},{longitude}"`
> 4. Retrieve saved primary contacts from `EmergencyContext`.
> 5. Dispatch the SMS automatically via cellular network using native SMS bindings.
> 6. Immediately trigger an automated phone call to the primary contact using native telephony intents.
> 
> Provide the full TypeScript module `emergencyDispatcher.ts` with error handling for missing permissions or empty contacts."

---

### Phase 5: Native Android Background Execution & Physical Hardware Buttons

#### Prompt 5.1: Background Service Configuration
> **Prompt:**  
> "To make Hifazat work when the phone screen is locked or app is in the background:
> 1. Explain how to configure a persistent Android Foreground Service in React Native / Expo (using `@config-plugins` or native Android code).
> 2. Show the exact `AndroidManifest.xml` permissions required (`RECEIVE_BOOT_COMPLETED`, `FOREGROUND_SERVICE`, `ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `SEND_SMS`, `CALL_PHONE`).
> 3. Write a background task definition using `expo-task-manager` / `react-native-background-actions` that keeps the accelerometer listener alive in background states."

---

## Comprehensive Testing Protocol

To ensure **Hifazat** reliably functions in life-or-death situations, test each layer thoroughly on **real Android physical hardware** (simulators cannot test SMS, phone calls, or background hardware sensors).

```
   +--------------------------------------------------------------+
   |                     Hifazat Testing Matrix                   |
   +--------------------------------------------------------------+
   |  Unit Testing      -> Location & SMS Payload Formatting       |
   |  Integration      -> Context + Local Contact Storage         |
   |  Hardware Testing -> Shake Thresholds & False Positive Check  |
   |  System Testing   -> Locked Screen / Low Connectivity Alert |
   +--------------------------------------------------------------+
```

### Test Cases & Procedures

#### Test Case 1: Phone Number Input & Persistence
* **Objective:** Ensure emergency numbers format correctly and persist after app restarts.
* **Procedure:**
  1. Open app $\rightarrow$ Emergency Contacts Screen.
  2. Enter valid number (`03001234567`) and save.
  3. Force kill the app and relaunch.
* **Expected Result:** Saved contact remains loaded.

#### Test Case 2: Shake Gesture Sensitivity & False Positive Prevention
* **Objective:** Ensure app triggers on deliberate 2-3s shaking, but NOT during normal activity.
* **Procedure:**
  1. Walk fast, jog, and place phone on a table abruptly with monitoring active.
  2. Deliberately shake phone continuously for 3 seconds.
* **Expected Result:** No alert during walking/jogging. Alert triggers successfully during continuous 3-second shake.

#### Test Case 3: Offline GPS & SMS Trigger
* **Objective:** Verify functionality when mobile data (4G/Wi-Fi) is turned OFF.
* **Procedure:**
  1. Turn off Wi-Fi and Mobile Data on the phone (Keep SIM cellular signals active).
  2. Press "Test Emergency Alert".
* **Expected Result:** App retrieves GPS coordinates via hardware satellite connection and drafts/sends SMS containing Google Maps URL via cellular network.

#### Test Case 4: Locked Screen / Background Trigger
* **Objective:** Verify background service execution.
* **Procedure:**
  1. Turn background monitoring ON.
  2. Lock the phone screen.
  3. Firmly shake the phone for 3 seconds.
* **Expected Result:** Foreground service detects shake $\rightarrow$ SMS sent $\rightarrow$ Emergency phone call initiated.

---

## Troubleshooting Common Vibe Coding Pitfalls

| Pitfall | Cause | Solution Prompt |
| :--- | :--- | :--- |
| **App crashes on launch** | Missing permissions in `AndroidManifest.xml` | *"Review AndroidManifest.xml and ensure SEND_SMS, CALL_PHONE, and ACCESS_FINE_LOCATION are explicitly declared."* |
| **Shake doesn't work when app closed** | Android OS kills background tasks | *"Configure an active Android Foreground Notification Service with high priority so Android OS doesn't kill the process."* |
| **Location returns Null** | GPS module timeout offline | *"Set location accuracy to `Accuracy.Balanced` or high, and implement a fallback to last known location."* |