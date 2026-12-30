# Иллюстрации «Марса 2050»

Ракета, космонавт и робот выполнены в стиле объёмных миниатюр. Это прозрачные изображения WebP. В игре не требуется движок 3D. Файлы лежат в `games/mars/assets/`, список для сборки находится в `apps/web/prepare.mjs`.

| Файл | Где используется |
| --- | --- |
| `rocket.webp` | На поверхности, при посадке, аварии и отлёте |
| `astronaut.webp` | Рядом с ракетой под флагом команды |
| `robot.webp` | В заголовке текущего дня |

При замене иллюстраций сохраняйте прозрачность и обрезайте пустые поля по контуру. На карте размеры заданы относительно панели колонии. Проверяйте пустую базу и базу с двумя рядами построек при пяти командах и на телефоне.

## Промпты для новых иллюстраций

Для каждой миниатюры во встроенном imagegen использовался общий промпт с отдельным описанием объекта и прозрачным фоном. Визуальным образцом служил лист с шестью постройками из этой игры.

### Общий стиль

Use the supplied image of six colony buildings only as the reference for material, palette, lighting and finish. Render ONE new isolated original game sprite for the same Mars colony game, as a polished 3D miniature with glossy ivory white aerospace enamel, tangerine orange accents, dark titanium joints, vivid cyan lights, bevel highlights, soft ambient occlusion and a slim dark contour. Match the reference's stylized 3D finish. Light from upper left. Simple bold shapes, clear silhouette, readable at 36 pixels. Show the entire object including extremities, centered with a little padding. Fully transparent background, no ground plane, no shadow outside the silhouette, no halo, no environment, no text, logos, writing or extra objects.

### Ракета

A chunky sleek vertically upright small retro-futurist rocket ship on its own landing fins, seen from a slightly elevated frontal three-quarter angle. Pointed orange nose cone, white curved fuselage with a single prominent round blue glass porthole with bright cyan glint, orange swept stabilizer fins doubling as landing legs with dark pads, visible dark engine nozzle underneath. Approximately twice as tall as wide. No flame, no smoke, no launchpad. Portrait composition.

### Космонавт

One brave cute full-body miniature astronaut in a relaxed standing pose facing slightly to the right, seen from a slightly elevated three-quarter front view. Big rounded white helmet with a single large glossy deep midnight blue mirrored visor, cyan sky reflections across visor top, orange ear covers and neck ring, white EVA suit, compact backpack, dark padded joints, tiny gloves resting by the sides, two well separated chunky boots. Stout game character about two helmet heights tall, readable silhouette. No visible face. No props.

### Робот

One floating friendly robot HEAD mascot for the game's briefing header. Nearly frontal, looking slightly to the right. A single horizontal rounded rectangular white shell, two small tangerine orange ear caps, one short aerial tipped with an orange ball. A broad dark navy glossy face screen with two glowing cyan oval eyes and a simple clear happy curved cyan smile. Chunky beveled edges, realistic dimensionality. Head alone, no torso, no appendages, no neck stand. Square composition.
