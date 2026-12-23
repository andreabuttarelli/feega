# Mobile: permissions and the App Store privacy form

What the pictures feature (photo library, camera, paste) adds to the app's store paperwork. Read from `mobile/app.json` and `mobile/src/device/photos.ts`.

## New native modules

| Module | Used for | Touches |
|---|---|---|
| `expo-image-picker` | Choose photos | The photo library through the system picker |
| `expo-camera` | Take a picture, scan the pairing code | The camera |
| `expo-image-manipulator` | Make the picture smaller, turn HEIC into JPEG, drop location data | Files the app itself made |
| `expo-clipboard` | Paste a picture, copy code | The clipboard |

## Info.plist texts (`mobile/app.json`)

| Key | Text |
|---|---|
| `NSPhotoLibraryUsageDescription` | Feega sends the photos you pick to the agent on your computer. |
| `NSCameraUsageDescription` | Feega scans the code on your computer to pair with it, and takes photos to send to the agent on your computer. |

`NSMicrophoneUsageDescription` is no longer added: the microphone is not used (`microphonePermission: false` on both camera plugins).

The photo library picker is the system one (PHPicker). It shows only what the person picks, so there is no library permission prompt and no access to the rest of the library.

## What leaves the phone

A picture goes only to the person's own computer, inside the sealed channel (X25519 + ChaCha20-Poly1305, protocol 2, done by Apple's CryptoKit) over the local network or the relay. It is resized to at most 1600 px on the long side, re-encoded as JPEG and stripped of location data (EXIF). Nothing is sent to Feega servers: the relay carries ciphertext it cannot read, and the pictures are not stored there.

The agent on the computer may send the picture on to its model provider (for example Anthropic for Claude Code). That is the computer's agent acting for its owner, not the app.

## Privacy form answers

Data types, for the Feega app itself (collection means leaving the device to Feega or a third party we use):

| Data type | Collected | Why |
|---|---|---|
| Photos or videos | No | Pictures go from the phone to the person's own computer, never to Feega. Apple counts data as collected only when it leaves the device to the developer or a third party. A relay that only forwards ciphertext does not read it. |
| Other user content | No | Same reason |
| Camera or photo access | Permission texts above | Not a data type on the form |

If the review team asks, the answer is: photos are processed on the device and sent end to end encrypted to the computer the person paired. If the relay ever stores pictures, or the app sends any to a Feega server, "Photos or videos" becomes collected, linked to the person, for "App functionality", not used for tracking.

## Not covered

Real camera use is not seen on a device yet: the simulator shows a test frame, and the camera permission prompt text was not read on a real phone.
