# Иллюстрации «Марса 2050»

Ракета, космонавт и робот выполнены в стиле объёмных миниатюр. Это прозрачные изображения WebP. В игре не требуется движок 3D. Файлы лежат в `games/mars/assets/`, список для сборки находится в `apps/web/prepare.mjs`.

| Файл | Где используется |
| --- | --- |
| `rocket.webp` | На поверхности, при посадке, аварии и отлёте |
| `astronaut.webp` | Рядом с ракетой под флагом команды |
| `robot.webp` | В заголовке текущего дня |

При замене иллюстраций сохраняйте прозрачность и обрезайте пустые поля по контуру. На карте размеры заданы относительно панели колонии. Проверяйте пустую базу и базу с двумя рядами построек при пяти командах и на телефоне.

## Ландшафт колонии

На поверхности Марса используются две панорамы WebP. За образец взяли небо и рельеф баннера в деталях игры, а для освещения и объёма — иллюстрацию жилого модуля. Пустая равнина оставляет место для двух рядов построек. Все объекты базы и эффекты событий отрисовываются поверх фона.

| Файл | Размер | Вид |
| --- | --- | --- |
| `terrain.webp` | 1224 × 310 | Долина между скалами под звёздным небом |
| `terrain-wide.webp` | 1860 × 288 | Широкая равнина с плато и горной грядой |

В `games/mars/play.html` каждая карточка показывает свой фрагмент панорамы через `.land::before`. Кадр зависит от места команды на поле и пропорций сцены. Изменения темы, хода и состава построек сохраняют выбранный вид. Для сцен от 5:1 действует отдельное кадрирование.

Граница гор и равнины проходит на уровне 60 % высоты сцены от верхнего края. В исходной панораме `terrain.webp` она находится на уровне 55 %, а в `terrain-wide.webp` — 59 %. При замене фона подстройте `--level` по этому ориентиру. Проверьте на соседних карточках, совпадает ли линия равнины, не обрезан ли спутник и хорошо ли видны постройки. Оба файла добавлены в список ресурсов Марса в `apps/web/prepare.mjs`.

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

### Долина

Встроенный imagegen с образцами `banner.webp` и `house.webp`.

Create one full-bleed ultrawide panoramic Mars landscape background for a 3D miniature space colony game. Use first reference (banner) as art direction: the deep violet star field and rosy sunset, tiny points of starlight, rich coral-red dusty ground, sunlit orange striated mesa cliffs and purple distant mountains. Second reference (white building) only informs the polished volumetric game rendering style. Paint a new EMPTY version of this landscape with no manmade objects at all. Output as wide as possible, aspect ratio 3:1 panoramic. The entire setting should look like a beautifully lit stylized 3D diorama with dimensional sculpted sandstone, atmospheric perspective, cool violet ambient shadows, orange rim light coming from the upper left, rich natural colors. This is a background plate for tiny objects that will be added in-game.
Composition needs to read even as a very thin horizontal strip through the middle of the image. Long low mountain range coming up to 27% from the top on the left and right, distinctive stepped mesas, successively hazier ridges to the middle. Low glowing peach light at the horizon. A single modest-sized detailed round dusty moon suspended in purple sky just above the distant ridge, near 65% across, about 24% down from the top. The horizontal base of mountains crosses at 48% of image height. Lower half is broad, level, open, warm red-orange dusty landing plain, mid-tone and clean to place game pieces, gentle wind-swept textures and a few soft elongated shadows, scattered little reddish pebbles, some small groups of rocks just at extreme bottom corners for depth. Keep center and lower 45% largely clear. Avoid large foreground boulders and large shadows. Avoid noisy high-frequency detail. The landscape fills the frame edge to edge without any borders or black bars. No buildings, domes, bases, rockets, astronauts, machines, roads, lights on land, plants, water, no text, no symbols, no interface.

### Широкая панорама

Встроенный imagegen с исходной иллюстрацией долины в качестве образца.

Compose an extra wide panoramic background texture for a Mars colony game from this reference. KEEP the polished stylized 3D diorama look, beautiful violet starry sky, warm rose sunset glow, burnt orange and burgundy eroded mesa cliffs and red rippled dusty ground. Paint a new much WIDER view with different distinct landmarks across its width so each part of the panorama has unique features.
Important: the game will crop just the MIDDLE HORIZONTAL THIRD of this picture (from y=33% through y=67% of the frame), so the whole gameplay scene needs to fit in that very slim central band. Use the widest aspect ratio 3:1, FULL bleed with no black bars. Think long telephoto zoom OUT. Horizon at y=48% of the canvas. The top 38 percent of the entire canvas is ONLY purple starry sky fading to pink, with some soft wisps. One small copper moon, 5% of the height in diameter, at x=29% y=39%. Low distant mountains as one long thin range, TOPS at y=40%, BASES at 50% of the full image height; on far left a pair of short red sandstone pillars, center a distinctive terraced red mesa bathed in golden sidelight, on the right sweeping receding dark craggy peaks. Backlit rock layers and depth, little drifting dust at the distant horizon. Bottom half below y=50% is all open level red Martian dust plain with sunlit streaks, a few little rocks and pebbles scattered sparingly, mid-tone, uncluttered, gently lit, visible fine sandy ripples. No large boulders, no structures, vehicles, characters, foliage, water, text, border, UI, or black bars. Do not let the terrain become too tall, much wider view than reference.
