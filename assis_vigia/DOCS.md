# Assis Vigia

**English** · [Português](https://github.com/devmatheusassis/assis-vigia/blob/main/assis_vigia/DOCS.pt-BR.md)

Detects people, animals and vehicles on the cameras you already have in Home Assistant. Everything is processed in your home.

## First steps
1. Start the app and turn on **Show in sidebar**.
2. In **Settings > Cameras**, choose your cameras.
3. In **Settings > Notifications**, select the phones and tap **Send a test notification**.
4. On **Home**, turn monitoring on.

Your phone needs the official Home Assistant app with notifications allowed.

## Language
Assis Vigia starts in English. To change it, open **Settings** (the last tab) and choose under **Language · Idioma**. The choice applies to every device and also changes the notifications, the log and the card. Sensor names stay the same.

The notification message follows the language unless you have edited it. Names you created, such as places, tags and automations, stay as they are.

## Detection
In **Settings > Detection**, start with the **Balanced** profile. If the processor gets too busy, use **Economy** or increase **Analyze every**.
For each camera you can choose the monitored area, what to detect, the sensitivity, the hours and the notification rules.
**Marked places** (door, gate, sidewalk) make notifications clearer: "Person at the door".

## Suspicious activity and alarm mode
- **Suspicious:** anyone who appears at night or while the home alarm is armed triggers a priority notification.
- **Alarm mode:** turns on the siren and lights and repeats the notification until someone confirms. It is off by default.
- To follow an alarm panel, such as Alarmo, turn on **Follow the alarm panel** in **Settings > Suspicious activity**.

## Dashboard card
1. In **Settings > Dashboards > ⋮ > Resources**, add `/local/assis-vigia-card.js?v=1.1.0` as a **JavaScript module**.
2. On your dashboard, add the **Assis Vigia: detections** card, or use:

```yaml
type: custom:assis-vigia-card
title: Latest detections
layout: grid        # grid or strip
columns: 3
count: 9
camera: Front door  # optional: a single camera, by its name in Assis Vigia
filter: true
suspicious: false
```

After updating Assis Vigia, change the number at the end of the address so your browser gets the new version.

## Sensors and events

| Name | What it is |
|---|---|
| `binary_sensor.assis_vigia_person`, `_car`, `_dog`, `_cat`, `_motorcycle`, `_bicycle`, `_truck`, `_bus` | On for 15 s after each detection |
| `binary_sensor.assis_vigia_status` | Monitoring is working on all cameras |
| `binary_sensor.assis_vigia_alarme` | Alarm mode triggered |
| `sensor.assis_vigia_galeria` | List of photos used by the card |
| `assis_vigia_detection` event | `type`, `score` and `camera` of each detection |

## Where photos are stored
- **History:** inside the app, visible only on the Assis Vigia screen. It is included in the app's backup.
- **Notifications and card:** copies in `media/assis_vigia`. Home Assistant only serves them to logged-in users, and they also appear in **Media** for the users of your home.
- **Tapping a notification:** opens a link that is valid for 24 hours, for that photo only. After that, or if Home Assistant restarts, see the photo on the Assis Vigia screen.
- To keep photos off the card, turn off **Settings > System > Dashboard gallery**.

## Troubleshooting
- **Something is not working:** use **Settings > System > Check now**. It tests the connection, AI, cameras, storage and notifications.
- **Notifications do not arrive:** check the selected devices, whether notifications are muted, and the permission on your phone.
- **False alarms:** increase **Minimum confidence** or **Confirmations** and reduce the monitored area.
- **Card photos do not show up:** Home Assistant's default media folder must be active. If you set `media_dirs`, include `local: /media`.
