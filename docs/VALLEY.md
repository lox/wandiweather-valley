# The 3D valley

`/valley` draws Wandiligong as it is now. Walk, fly, glide, ride Mystic Bike Park or drag the time strip from a day ago to two days ahead. Go exports the static viewer and WandiWeather supplies live weather.

## What is surveyed and what is guessed

The model covers 10 km by 18 km at full detail, from Bright to the head of Morses Creek, with the ranges beyond at lower detail.

| Part | Source | Trust |
|------|--------|-------|
| Ground shape | Vicmap 10 m elevation | Bright station stands at 312 m in the model, 313 m on record. Banks and cuttings narrower than 10 m are missing. |
| Trees | Meta and WRI canopy height at 1 m, worked out from satellite photos of February 2019, or December 2016 in the eastern quarter | 657,374 crowns stand where the photos show them. 1.8 million more fill the same closed forest. Pines are grown forward, and harvested and replanted blocks follow the satellite pass of 22 December 2026. |
| Ground colour | Sentinel-2, six two-month composites and the latest clear pass | 10 m pixels. Roofs and tree shadows are painted over with the open ground around them, and evergreen trees keep their summer colour. Grass, stones and leaf shapes are drawn in. |
| Buildings | Overture outlines, about half with heights | Position and shape are mapped. Walls, roofs, windows and verandas are typical, not real, except at the [public landmarks](#public-landmarks). |
| Creeks | OpenStreetMap for Morses, its west branch, Growlers and Snowy, and Vicmap for the rest | The viewer follows the mapped course, with small shifts to avoid roads. It generates the bed, sandbars, rocks, vegetation and fallen timber. Flow speed is an estimate based on slope and the cross section under water. |
| Roads, bridges, dams | OpenStreetMap | Position is mapped. A way that crosses a flowing creek with no bridge mapped gets a plain one. The two swing bridges follow photos. |
| Fences, grass, undergrowth, fallen wood | Local roadside observations and land cover | Away from the modelled road, fences follow Vicmap property lines. The rest is a guess from photos, placed by land cover. |
| Sun, Moon, stars | Computed | Sun and Moon within 0.1° of PyEphem while they are up. |

Vicmap's 1 m LiDAR and aerial photos would be better, but their licences do not allow this use.

## Public landmarks

The places people visit are built by hand to match photos of them. [`landmarks.js`](../internal/valley/web/js/landmarks.js) says where each one stands and which surveyed outline it replaces.

**Private houses stay plain blocks, on purpose.** The model must not show anyone's home, garden or sheds in more detail than the outline survey does. The old churches and post office are homes now, and the old stores have closed, so they are blocks too.

| Place | Follows | Guessed |
|-------|---------|---------|
| Wandi Pub, Nightingale Bros, 5 Acres | Photos | Where each table and plant stands |
| Primary School, Manchester Unity Hall, old library, State Battery | Photos matched to each other and to the outlines | Sides that no photo shows, the battery's back fence and power pole |
| Alpine Park | A festival map's drawing of the pavilion and bandstand, a photo of the shelter and the serpent | Colours, swings and slide |
| The Diggings, water wheel | Photos | The Chinese Pavilion and the adit |
| Mystic launch and bike park, Huggins Lookout, Clear Spot cairn | Photos, and the flying club's account of its turf | Most of the bike park's shelter, the mast on Clear Spot, all that stands beside the landing paddock |

- The Nightingale Bros shop is too new for the outline survey. Satellite passes show it at 291 m west and 823 m south of the map's origin, beside a lawn that OpenStreetMap still has as orchard. Its size is measured from its photo, with a parked car and the wheel stops for scale.
- The hedge maze closed in 2019. The canopy survey of that year still sees it, so the build clears it.
- [`signs.py`](../tools/valley/signs.py) draws the lettering in open fonts. Where a photo shows a sign but not what it says, the words are grey lines.
- The photos are not in the repository, because other people hold the rights to them.

To add a landmark, write a function that builds it with the parts in [`joinery.js`](../internal/valley/web/js/joinery.js) and list it in `landmarks.js`. The destinations and the shortlist for **Scenes** are in [`places.js`](../internal/valley/web/js/places.js). Each destination and preview has a WebP thumbnail captured from the viewer at `internal/valley/web/scenes/<id>.webp`. The browser loads the images as you browse. Expand **More landmarks** or **More views** below the featured cards to visit the remaining destinations.

## From Bright along Morses Creek Road

Choose **Scenes → Landmarks → Cobden Street** to see the road at walking height. Expand **More landmarks** for **The avenue**, **Dunphys Hill**, **A valley through time** and **Taylors Bridge**. The first sign is above the cutting. The illustrated panel stands further along, beyond the crest.

The [roadside model](../internal/valley/web/js/roadside/route.js) adds the street trees, kerbs, signs, fences, overhead lines, orchard netting and bridge approaches. The public landscape is an interpretation of summer observations. Distances, species, dimensions, artwork and the shape of the cutting are estimates. The bridge taper and the bank profiles are visual corrections to the map. The model is unsuitable for navigation or measurements.

- [Layout](../internal/valley/web/js/roadside/layout.js) contains only baked scene geometry and ground material codes. The worker builds the rest from the streets and terrain packaged with the viewer. There is no runtime survey dependency.
- [Alignment](../internal/valley/web/js/roadside/alignment.js) measures along Morses Creek Road from Coronation Avenue. The left side is positive looking towards Wandiligong. If a map rebuild changes the road, check the tie points in Bright, at the cutting and at Taylors Bridge before publishing.
- [Roadside trees](../internal/valley/web/js/forest.js) take precedence over the older aerial canopy in the observed gaps on each side of the road. Beyond those gaps, a roadside tree at least 8 m tall supersedes an aerial tree of that size within 2 m of its trunk. The model checks the roadside position for obstructions first. This rule leaves landmark plantings and orchard rows alone. The young end of one orchard at Taylors Bridge has smaller crowns on the same row centres.
- The tree records encode 16 forms. Purple-leaved ornamentals use the deciduous broadleaf shapes at both detail levels and in the distance atlas. Their summer colour stays distinct from green broadleaves. The poplar shape carries foliage up the central stem so its tip remains connected in the tall windbreaks.
- [Road signs](../internal/valley/web/js/roadside/panels.js) share the existing landmark sheet. [Drains](../internal/valley/web/js/roadside/drains.js) and [cut faces](../internal/valley/web/js/roadside/cutting.js) use matching ground heights for the renderer and the worker that seats the posts.
- The [Cobden Street elms](../internal/valley/web/js/roadside/bright.js) have individual placements and orientations. At street level three branching patterns give the trees their low forks, wide bowls and projecting side limbs. They share the existing avenue silhouette at long range.
- The [iron shed](../internal/valley/web/js/roadside/shed.js) replaces the simple building beside the heritage panel. A timber fence fronts the [hotel](../internal/valley/web/js/pub.js), with a separate path through its barrel planters. The [turnout](../internal/valley/web/js/roadside/turnout.js) has a worn gravel loop with the paddock fence set back behind it.
- [Apple netting](../internal/valley/web/js/roadside/nets.js) covers the three modelled blocks from November through May and hangs in bundles along the wires from June through October. The [viewer](../internal/valley/web/js/built.js) uses the scene date in Melbourne time for both the mesh and its shadow. The months are estimates. [Australian growers](https://apal.org.au/four-growers-share-their-insights-into-netting-options/) describe tying nets up in winter and releasing them after flowering. [Nightingale Bros](https://www.nightingalebros.com.au/frequently-asked-questions.html) lists a February to June picking season. Exact dates for individual blocks are unknown.
- Keep personal travel history, driveways, vehicle imagery and reference photos out of the viewer. The public viewpoints above use road geometry.

## Weather

`GET /api/valley` ([`valley_data.go`](https://github.com/lox/wandiweather/blob/main/internal/api/valley_data.go)) is the only source. Its `condition`, `current` and `hours` are the widget's, so the words and numbers match the front page. It adds a day of `IWANDI25` readings, the cloud forecast for those hours and each station's position.

[`weather.js`](../internal/valley/web/js/weather.js) turns that into a scene. Readings hold until now, then the forecast eases in and takes over once the last reading is an hour old. If the station has been quiet that long, the page says so. With no forecast either, the page draws a fair day and says there is no live weather.

- **Cloud by day** comes from the station's light sensor. `readings[].sun` is the sunlight as a share of the brightest at that time of day in the last three weeks, so ridges and nearby trees cancel out. The share is left out when a clear sky would give under 150 W/m².
- **Cloud at night and ahead** comes from ECMWF.
- **Cloud height** follows the gap between temperature and dewpoint. **Fog** needs still, saturated air under a low Sun.
- **Rain** uses the same between-tips rate as the front page.
- **Wind** at the station moves the trees and grass, and fills the windsocks at the flying sites.

The weather sets cloud amount, height and drift. [`air.js`](../internal/valley/web/js/air.js) shapes individual clouds with noise and uses the same shapes to cast their shadows. At low sun angles the shadow map follows the line from the viewer to the Sun, which can meet the clouds kilometres away.

Fog pools over the valley floor. Where the creek bed holds water, a thinner layer of mist rises and drifts with the wind. Its strength follows the same calm, damp conditions as valley fog. The exact banks of mist and gaps in the clouds are simulated. Shafts of light follow the shadows of clouds, ridges and nearby trees.

## Wildlife

Open **Scenes → Animals → Wildlife at your chosen time** and choose **Kangaroo paddock** at dawn or dusk, or **Kookaburra gum** during the day. Both keep the time and weather on the strip. Look for magpies stepping between patches of short grass, pairs of crimson rosellas in the gums and currawongs on bare limbs. In strong wind or heavy rain the birds sit out the weather.

The animals and their locations are simulated. Kangaroos graze in 16 handpicked clearings and in additional [paddocks](../internal/valley/web/js/paddocks.js) identified from the map. Each new mob needs gently sloping grass near shelter and enough space to bound away clear of fences, roads, buildings and water. The same map gives the same territories on every visit.

Choose **Scenes → Animals → Simulated encounters** for six featured encounters at preset times. The links below open all eleven wildlife previews. **Reset view** brings the animals back. **Exit** restores your camera and time of day.

| Scene | What to watch for |
|---|---|
| [Kookaburra](https://wandiweather.com/valley?scene=birds) | Turn sound on and wait for the bird to call. Its bill follows the notes. Look for the blue wing tips and the claws gripping the sloping branch. |
| [Crimson rosella](https://wandiweather.com/valley?scene=rosella) | Look for the blue cheek patches, scalloped back and long tail. |
| [Flock takeoff](https://wandiweather.com/valley?scene=flock) | After a short pause, 30 white cockatoos lift from the trees and pasture. Listen for the lead bird as the flock crosses the clearing and banks back to land. |
| [Sulphur-crested cockatoo](https://wandiweather.com/valley?scene=sulphur) | Watch the yellow crest unfold and fold back down. |
| [Gang-gang cockatoo](https://wandiweather.com/valley?scene=ganggang) | Look for the male’s red head and curled crest. His mate has a grey head. |
| [Galah](https://wandiweather.com/valley?scene=galah) | Find the pink lookout on the branch and the rest of the flock feeding in the short grass. |
| [Yellow-tailed black cockatoo](https://wandiweather.com/valley?scene=yellowtail) | Look for the yellow cheek patch and long tail panels. |
| [Morses Creek](https://wandiweather.com/valley?scene=creeklife) | Watch for dragonflies over the pools and a pair of swallows banking along the creek. Fallen leaves drift with the current around rocks and sticks. |
| [Kangaroos](https://wandiweather.com/valley?scene=roos) | Watch a grazer brace on both hands and its tail, then swing both feet forward. Walk closer to see the mob bound away. |
| [Eastern grey](https://wandiweather.com/valley?scene=portrait) | Watch the lookout turn its ears and head before it returns to grazing. |
| [Pouch joey](https://wandiweather.com/valley?scene=joey) | Look below the mother's hands for the joey. It ducks back into the pouch as she leans down. |

[Wildlife](../internal/valley/web/js/wildlife.js) runs on elapsed time, so speeding up the forecast keeps the animals moving at their usual pace. The viewer shares meshes across the flock and mob, adjusting detail to each animal's size on screen. Close to a mob it adds fine guard hairs and a moving shadow on the grass and soil. The grass parts under the animals as they shift their weight. The animal portraits soften the background while the animal is in view. The forest shadow maps can stay cached as the animals move. Reduced motion keeps the perched birds and grazing mobs still and skips the swallows, insects and falling leaves.

Each of the 16 original clearings has a [cockatoo flock](../internal/valley/web/js/flocks.js). Approach the birds on foot or fly low over the paddock to see them take off. They follow individual paths around the clearing and return to their original branches or feeding spots. The portraits hold the flock at rest. If you turn on reduced motion during a flight, the birds return to their perches or feeding spots immediately.

## Listening to the valley

Your first visit starts silent. Tap **Sound on** when the valley opens or use the speaker button to turn sound on and adjust the mix. You can also click or tab into the 3D view and press **M** to toggle sound while the view has focus. Your browser remembers your choice immediately, along with the overall volume and separate levels for creeks, wind and rain, wildlife and **Bike & flight**. If you left sound on, playback starts when you interact with the valley on your next visit.

The 28 [sound files](VALLEY-SOUNDS.md) total about 3.0 MB. They load on demand and each has its own cache address. Hiding the tab suspends playback. Switching sound off cancels outstanding downloads and closes the audio context.

Try these scenes with headphones. Choose **Creek mist** or **Thunderstorm** under **Scenes → Weather**. Use the links below for **Summer gusts** and **Evening shower**. **Exit** restores your previous view and weather.

| Scene | What to listen for |
|---|---|
| [Morses Creek at dawn](https://wandiweather.com/valley?scene=mist) | Face across the creek, turn around, then follow the faster water. Listen for a bird calling from a nearby gum. |
| [Summer gusts](https://wandiweather.com/valley?scene=wind) | Switch the wind off and listen for cicadas in the gaps. Fly above the trees to leave the insects behind. |
| [Wandi Pub in a storm](https://wandiweather.com/valley?scene=storm) | Walk out from under the verandah. The roof drumming recedes and the open rain brightens. |
| [Evening shower](https://wandiweather.com/valley?scene=night) | Listen for banjo frogs along the wet bank and crickets after dark. |

[`habitat.js`](../internal/valley/web/js/habitat.js) samples mapped water, tree crowns and roofs around the eye. It sums short stretches of creek by length, width, speed and distance. The quiet water and whitewater can come from different directions on a bend. [`soundscape.js`](../internal/valley/web/js/soundscape.js) follows the moving gust pattern used to bend the trees. It estimates shelter and muffles sounds behind intervening terrain. Wildlife follows the selected Sun and season, the weather and the habitat. The live feed currently reports rain without identifying thunderstorms, so you’ll hear thunder only in the storm preview.

[`sound.js`](../internal/valley/web/js/sound.js) pans the broad layers in stereo and uses Web Audio's binaural filter for individual calls. A nearby call follows the bird, even if it takes flight. You can also hear distant birds beyond the visible flock. The audio clock keeps its normal pace when the time strip plays faster. A failed recording leaves the others playing, with a warning in the sound panel.

## Riding Mystic Bike Park

Choose **Bike** to start a **Free ride**. From **Walk** you mount where you stand. Turn on the spot to pick a direction, pedal to set off and coast by releasing the pedals. You can leave a trail, cross the valley or keep riding past the end of a descent. You control your speed and there’s no clock. Open **Help & settings → Bike** for the controls.

To drop in, line up a downhill landing in **Fly** or **Glide** and choose **Bike** while still airborne. Fly carries forward speed up to 80 km/h and keeps your heading. Glide carries your ground track, including wind drift, and your climb or sink rate. During the drop the speedometer includes vertical speed and the display shows how far the tyres are above the ground. Switch low to ride away cleanly. A high drop onto flat ground can throw you. The shortcut `/valley?bike` from the opening view still starts on the dirt at Flight School.

Open **Game modes** to choose a ride and set **Trail conditions**. **Valley weather** follows the time strip by default. **Sunny · dry** and **After rain · wet** set the ride at 2 pm in the season you chose in **Scenes**, or on a summer afternoon if you left it on **Today**. Select a trailhead to confirm the conditions, or choose **Free ride here** to stay where you are. Closing the menu keeps the current conditions for retries.

- **Free ride** is the default. You steer and control your speed. A little steering help keeps you lined up with the trail when you release the keys. Open `/valley?bike=flight-school` to start a free ride at Flight School.
- **Follow trail** steers along the trail while you choose your line. With **Pace** on, the bike pedals out of slow sections and brakes into turns. Switch it off to control speed yourself. The steering help stays on.
- **Time trial** switches off all steering help. You steer, pedal and brake. The clock starts on your first pedal stroke. The corner cues warn you when to brake. You can ride wide onto the shoulder, but if you leave the course your progress stops and the clock keeps running. Ride back to where you went off or use **Rejoin** to return up to seven metres before the missed turn. Cross between the finish posts in the downhill direction to record a time. Best times last until the page closes or reloads.

Try Couch Surfer for mellow rollers, Flowmingo for a long descent or Flight School for tabletops. Wiggles has tight switchbacks. Old English, Boogaloo and Mystic DH have steeper, rougher ground.

| Action | Keys | On screen |
|---|---|---|
| Start or pedal | W | Drag up |
| Brake | S | Drag down |
| Automatic pedalling and braking in Follow trail | | Pace on or Pace off |
| Back up in Free ride or Time trial | Press S again from a stop | Drag down again from a stop |
| Lift the front wheel | Hold Shift + W or Shift + ↑ on a straight | Hold Lift / slide and drag straight up |
| Adjust your line or carve | Tap or hold A or D, or the left and right arrows | Drag left or right |
| Put the inside foot out | Hold Shift while steering | Hold Lift / slide while steering |
| Tuck out of the wind | Hold Shift alone | |
| Load the suspension, then hop | Hold and release Space | Hold and release Hop |
| Switch camera | V | Rider for handlebars, Chase for third person |
| Pause or resume | P | Pause or Resume |
| Drop or move a practice marker | B | Mark |
| Rejoin after running wide | R | Rejoin |
| Retry from the marker or gate | R | Retry |
| Leave the bike | Esc | Fly or Walk |

### Effort and grip

Hold **W** or drag up to sprint out of a corner. The rider stands over the pedals under load, then settles into a sustainable rhythm. Coast to recover between efforts. On a fast, steep descent the rider stops pedalling, drops the heels and moves behind the saddle even if you keep holding **W**.

In Free ride, sealed roads carry speed further than gravel. Listen for the quieter hum of the tyres as you roll onto asphalt. At the verge the resistance builds again. Allow more braking distance in the wet.

Carry momentum into a climb. If the lowest gear or rear tyre runs out of purchase, the rider steps off. Keep pedalling to push and release to stop in Free ride or Time trial. Wet ground makes the climb harder. Turn across the slope to find an easier gradient and the rider will get back on.

If you nose into a tree in Free ride or Time trial, hold **S** from a stop to walk the bike backwards. Steer as you step back to point the front wheel towards the trail. If you braked to a stop, release the brake and press it again to back up. Keeping it held lets you stay parked on a slope.

If **Front slipping** appears, ease off the turn or put a foot out. A sustained slide can wash out the front wheel. A glancing impact deflects the bike, while a hard square hit can throw the rider. After a fall the camera follows the rider getting back up, then returns to your chosen view. The time trial clock keeps running.

### Wheelies and suspension

Try **Shift + W** on a straight at jogging pace. Keep pedalling to ride on the rear wheel. The rider balances over the back axle and you can tap **A** or **D** to adjust your line. Release **Shift** for a gentle set-down, or tap **S** to bring the front down sooner. At high speed the pedals have less leverage. To put a foot out instead, start steering before you hold **Shift**.

The rear tyre keeps driving over the ground while the front spins freely. On two wheels, the fork compresses first and the shock follows as the back wheel arrives. Braking loads the fork, pedalling loads the rear, and both ends extend in flight.

### Sticks, logs and rocks

Try **Wiggles** from Game modes or open `/valley?bike=wiggles`. After the first hairpin, ride over a stick, pick a line between the rocks, then look for a log about 53 metres from the gate. Pass on the right or roll over it and listen for each tyre. Mark the approach with **B** to compare techniques. Lift the front with **Shift + W** and the rear shock takes the hit. To clear both wheels, hold **Space** to load the bike, then release a little before the log.

Small branches tap the wheels. Higher obstacles cost speed and wet timber has less grip. Hitting a tall fallen trunk squarely at speed can throw the rider. If a boulder stops you, release the brake and press **S** to back away in Free ride or Time trial.

The [trail obstacles](../internal/valley/web/js/trail-obstacles.js) are game placements. In Free ride, the tyre model also samples the valley’s fallen wood, larger verge stones and creek cobbles. It approximates irregular surfaces with rounded profiles. Fine litter and loose gravel contribute to the surface texture and rolling resistance.

### Linking turns

In Free ride, tap to make small corrections and hold to lean into a full turn. The rider helps settle the bike along the dirt when you release the key. This steering help fades as you turn away or cross a trail. If you run wide, **Rejoin** puts you back on the dirt about seven metres before the missed turn. It’s available for the next 60 metres of riding. You stay in Free ride.

The corner cue adds **Brake** if you’re carrying too much speed for the approaching turn. Release the brake to give the tyres more grip. Try entering a banked bend high and coasting through the exit. For a tighter line, hold **Shift** while steering. The rider extends the inside boot and scrubs speed with the rear brake. Let go to straighten up and pedal away. On guided descents Shift lets you use more of the trail width and the boot comes out in tight turns.

Try steering off the lip of a tabletop. The bike swings under the rider while the camera follows the flight path. Release the keys to bring the wheels back in line for landing. Match the downslope to carry speed into the next jump. Landing hard on the flat compresses the suspension and scrubs speed. A steep drop with little forward motion can still cause a fall.

To practise a jump or corner, press **B** on the approach with the tyres on the ground. Press **R** to return at the recorded speed with the same position, heading, suspension, wind, time of day and ground wetness. Use **−** and **+** to set **Entry** between 0 and 80 km/h for the next retry, or tap the number to restore the exact recorded speed. In Free ride, **End practice** clears the marker and lets you keep riding. In Follow trail and Time trial an orange pin marks the start on the distance bar. Marking ends a time trial immediately and keeps the same manual handling for practice. **New run** clears the marker and returns to the gate.

### How the runs were built

[Mystic's ride guide](https://www.elevationmystic.com/bright-mtb-trails/) informed the choice of trails and their character. [Victoria’s High Country](https://www.victoriashighcountry.com.au/ride/mountain-biking/mystic-mtb-park/) gives useful distance checks. [Singletrack](../internal/valley/web/js/singletrack.js) follows the OpenStreetMap ways and Vicmap heights in the existing valley model. It joins short gaps at crossings, rounds tight corners and starts Flowmingo on the crest above its uphill approach. The selector shows the distance between game gates. The Wiggles gate sits five metres along the surveyed line to clear the bank behind the bike. The model estimates trail widths, berms, jump locations and shapes, rocky sections, signs and difficulty. Use the park's own information for real rides.

[REI’s guide to berms](https://www.rei.com/learn/expert-advice/mountain-biking-berms.html) and [Australian Mountain Bike’s foot-out technique](https://www.ambmag.com.au/feature/skills-how-to-nail-foot-out-corners-484306/) informed the rider’s body position and the speed cost of sliding. [Bike ground](../internal/valley/web/js/bike-ground.js) finds the trail under the tyres in either direction. In Free ride the rider uses the local bend and sideways speed to request a correction. Tyre grip limits that correction just as it limits a key press. In [Time trial](../internal/valley/web/js/bike-trial.js) the game measures progress along the chosen trail without steering the bike.

[Hurst and Atkins’ downhill power study](https://pubmed.ncbi.nlm.nih.gov/17115519/) informed the short bursts of pedalling. [REI’s climbing and descending guide](https://www.rei.com/learn/expert-advice/mountain-climbs-descents.html) informed the weight shifts. The game estimates power, fatigue and grip. The times between gates are simulated.

[Liv’s wheelie guide](https://www.liv-cycling.com/global/campaigns/how-to-wheelie-on-a-mountain-bike/23878) informed the pedal stroke and rear brake response. The model uses 160 mm of travel with 40 mm of sag and separate compression and rebound rates, drawing on the [RockShox suspension guide](https://docs.sram.com/en-US/publications/5ODr3E6BhL1uWDnWhq4ATB/UM%20-%20Suspension?models=fs-sid-bnwc-b3). The [Visit Victoria photos of Mystic](https://www.visitvictoria.com/regions/high-country/see-and-do/outdoor-and-adventure/cycling/mystic-bike-park) informed the riding stance, worn clay and pine forest edges. The trail details are generated in the game.

[Downhill](../internal/valley/web/js/downhill.js) steps at 120 Hz. A 91 kg bike and rider lose energy to rolling resistance, wind and braking. The two wheel contacts are 1.26 m apart. Each end has 160 mm of damped travel. Banking supplies some of the cornering force, and the tyres share their grip between braking and turning. The bike can leave the ground over a crest. The slope at touchdown determines the impact. [Tyre marks](../internal/valley/web/js/tyre-marks.js) follow the terrain under loaded, slipping wheels. They survive retries and fade over 8 to 16 seconds of riding, more slowly on wet ground.

The rolling start and speed adjustment take inspiration from [Max Lindberg's Skispil](https://github.com/Max-lindberg/skispil/blob/47098a558ac3fbc9bee81c1a970320a00bec3b67/index.html). The [camera tests](../tools/valley/ride-sightlines.test.mjs) ride Flight School and Wiggles at 60 Hz, project landing and exit points against the rider and terrain in landscape and portrait, and cycle the suspension to check the horizon.

## Gliding

For a running launch, choose **Scenes → Views → Mystic launch**. In **Walk**, hold **Shift + W** to run downhill, then tap **Space** to raise the wing. The pilot keeps running as the wing fills. A headwind helps. If the slope is too gentle or a tailwind leaves you short of airspeed, you stay on foot. Press **S** during the run to cancel.

For an assisted start anywhere, choose **Glide** beside **Walk** and **Fly**. The wing opens facing the same way. On foot or among trees, you rise to 45 m above the ground or higher to clear the canopy. In open air, you keep your altitude.

| Control | Action |
|---|---|
| A and D, left and right arrows, or drag sideways | Turn gently. Hold Shift with a direction key for a hard turn. |
| W, up arrow or drag up | W or ↑ applies half speed bar. Hold **Shift + W** or **Shift + ↑** for full speed. |
| S, down arrow or drag down | S or ↓ applies light brake. Hold **Shift + S** or **Shift + ↓** for full brakes. |
| Eye button or V | Switch between chase and pilot views. |
| Waveform beside the wind gauge | Toggle the variometer’s lift and sink tones independently of the speaker in the top toolbar. |
| Fly or Esc | Hover at the pilot’s position. |
| Walk | Descend to the ground below the pilot. |

Watch the wing in chase view. The trailing edge curls down on the side you brake. The wing briefly slips sideways as you enter a turn, then the pilot swings underneath it.

To turn, the pilot shifts weight and pulls the inside brake. For a hard turn, hold **Shift + A** or **Shift + D**, or drag all the way to one side. After a few seconds the wing spirals down, trading height for speed. Release to level out. The wing can surge and regain some height as it slows.

Hold **S** or drag down a little to slow your descent. Deep braking makes the wing sink faster. Hold **Shift + S** in the air to stall. The wing falls behind you and the seat drops sharply. Keep holding and the tips curl in, then billow out as the canopy rocks back and forth. You drift slightly backwards through the air. Listen for the fabric on each swing. Release and the wing surges forwards, losing more height as it recovers.

To try it above Bright, open `/valley?paraglide=practice#-155,3872,450,330,-7`. In still air the simulated drop peaks around 11 m/s, then averages 8.3 m/s. In a thermal, the climb gauge shows a slower descent because the air is rising.

Just before touchdown, press **Shift + S** or drag all the way down to flare. The wing trades speed for a softer landing. Brake too early and the effect wears off before touchdown. The pilot runs a few steps as the wing settles, then you’re back in **Walk**.

At contact the [wing physics](../internal/valley/web/js/paraglider.js) measure speed into the local slope and speed along it before resetting the pilot. A harder impact bends the knees further, pitches the harness forward and gives a heavier first footfall. Speed along the slope carries the pilot into the run. The boots and sound follow the distance covered. The chase view stays back through the run and fades into Walk. With reduced motion it cuts directly to Walk. In pilot view you’re already at eye height.

A sudden loss of airflow under one tip can fold it under. The pilot rolls and turns towards that side, and the lines go slack. When the centre and both tips unload together, the leading edge can fold across the span. The wing slows, then surges as it fills. Using the speed bar makes a collapse more likely in rough air. Listen for the fabric rustling and the snap as it reopens.

Beyond the detailed walking map you return to **Fly**. Saved views open hovering. The old `/valley?paraglide` shortcut opens a wing at the starting view.

For a listening flight, turn on the top speaker, choose **Glide** and press **V** for the pilot's view. Hold **W** to hear the lines sing a little higher, then brake with **S**. Roll into a turn to hear the harness shift and air rush past the outside ear. Switch back to the chase camera to hear the valley more clearly. The **Bike & flight** slider also controls nearby wings passing you in Walk and Fly.

[`flight-sound.js`](../internal/valley/web/js/flight-sound.js) follows airspeed, bank and changes in rising air. The canopy flutters as you enter and leave a thermal and quietens in steady lift. On touchdown, [`landing-surface.js`](../internal/valley/web/js/landing-surface.js) checks the ground and channel under the pilot's feet to choose between footsteps and splashes. Raised decks sound like timber, and hard ground uses shorter, higher-pitched steps.

Choose **Landing practice** from Glide or open `/valley?paraglide=landing`. The [lessons](../internal/valley/web/js/landing-practice.js) all finish at the windsock paddock near Mystic.

- **Flare** starts 10 m up, lined up with the field. At **Flare now**, hold **Shift + S** or drag fully down until touchdown. Compare your flare height and impact speed after each attempt.
- **Approach** starts 80 m up and off to one side. Use the arrow to line up with the field.
- **Full landing** starts 250 m above the paddock. Fly downwind until the arrow points back to the field.

**Try again** or **R** restarts the chosen approach, even mid-flight. Each attempt begins with the same open wing, light northerly and gust pattern. During the lesson the wind and wing advance together at 60 steps per second and thermals are off. Choose **Continue** after landing or **Exit** in the air to restore valley weather.

Wind and sunlight follow the valley’s time strip. **Sunny practice** temporarily sets a sunny summer afternoon with a light northerly. Choose **Valley weather** or leave Glide to return to the previous time and season.

To try a short approach near Mystic, open `/valley?paraglide=practice#-1456,2640,160,325,-7`. In Sunny practice, the orange arrow gives the heading to a nearby thermal, allowing for drift. Let go of W and S. At **Gentle right**, hold **D** or drag partway right to circle in the thermal. The practice strip shows how much height you’ve gained since entering the turn.

Two **Gusty practice** links use a simulated northwesterly at 36 km/h gusting to 63 km/h. Leave the controls centred to fly through the same patch of broken air from different angles. The wing responds to the terrain and moving wind, so steering or changing speed can change the outcome.

- Open `/valley?paraglide=gusts#-1915,1265,103,166,-7` for a left tip fold after about five seconds.
- Open `/valley?paraglide=gusts#-1953,1283,131,132,-7` for a frontal collapse after about nine seconds.

Choose **Valley weather** to return to the time strip. The usual practice button still starts the sunny afternoon.

**Follow lift** lets you watch the approach and circle. The [practice guide](../internal/valley/web/js/guidance.js) steers using the same wind and flight physics you do. Steer, brake, use the speed bar or select **Take over** to resume manual flight. The guide lets go if the climb fades. If there’s no thermal in reach, try starting higher.

The white arrow points downwind relative to the pilot. The wing glides at 36 km/h through the air with the controls released. If one wingtip reaches rising air first, it lifts and the wing banks. Wind blowing uphill gives ridge lift. In dry sunshine look for other wings or eagles circling in rising air. The climb reading turns green when you gain height. The variometer beeps faster and higher in stronger climbs, stays quiet in a normal glide and gives a lower tone in strong sink.

In either Glide camera, aim between the rising orange arcs. They wrap around the thermal’s core and fade as you enter it. Circle when the climb reading turns green. Low amber wisps mark ridge lift along windward slopes. Walk and Fly hide both kinds of markings. The best hillside changes as the Sun crosses the valley. Passing cloud shadows weaken a climb gradually. The higher you climb, the farther downwind you’ll find the centre of the rising air.

[`thermals.js`](../internal/valley/web/js/thermals.js) samples terrain, land cover and canopy across the detailed valley. It checks which slopes receive direct sunlight, including shade cast by nearby ridges, and samples the same moving cloud shadows you see on the ground. Warm patches compete to feed a column. Wet ground and strong winds weaken it, and lift fades near cloud base. [`paraglider.js`](../internal/valley/web/js/paraglider.js) adds ridge lift.

In Walk, Fly and Glide, [eagles](../internal/valley/web/js/eagles.js) patrol the ridges and creek and circle in lift. Look for [other pilots](../internal/valley/web/js/soaring.js) leaving Mystic, gliding over the spur or turning above a field before landing. The model has four landing fields, including the paddock by the windsock. On a dry overcast day you may see a single pilot and a few eagles. Sunshine and light winds bring out more of both. Birds can still be out when gusts or low cloud keep pilots on the ground.

The three windsocks on Mystic and the one at the landing paddock point downwind. The same gusts that fill the windsocks move the trees and grass and carry your wing across the valley. The position of the landing windsock is approximate.

The wind aloft, birds, pilots and lift are simulated. The stall and collapse responses are approximations for the game. The model omits spins, tangled lines and reserve deployments. Do not use it to learn recovery manoeuvres or assess real flying conditions.

## Rebuilding the model

`tools/valley` downloads the sources, puts them in one metre grid around 36.78°S 146.98°E (GDA2020 / MGA zone 55) and writes `internal/valley/web/model`. Never edit those files by hand. A rebuild from cached downloads takes four minutes and gives identical files.

```bash
# Name steps, such as "features trees", to rebuild only those.
uv run --python 3.13 --with-requirements tools/valley/requirements.txt python -I tools/valley/build.py
```

Run one build at a time: the steps share `manifest.json`. Downloads and slow steps are kept in `~/geo/cache` (2.5 GB). Delete a source there to fetch it again.

`features.json.gz` derives from OpenStreetMap and Overture, so it stays under the [ODbL](https://opendatacommons.org/licenses/odbl/). The help panel on the page credits every source.

## Previewing the Cloudflare build

Run from the repository root with Go and Node 22.19 or newer. The exporter requires a new output directory. Move the previous `dist` aside before rebuilding.

```sh
d=tools/valley/cloudflare
go run ./cmd/valley-export "$d/dist" && cp "$d/_headers" "$d/dist/"
npx -y wrangler@4.177.0 dev --local -c "$d/wrangler.jsonc"
```

Open `/valley` on the preview server. It fetches public weather from WandiWeather. To replay a snapshot instead, save `curl -fsS https://wandiweather.com/api/valley` output as `dist/api/valley` under the same directory before starting Wrangler. Only use a clean export for deployment.

The config has no production route. On `wandiweather.com`, only `/valley*` should reach the Worker, including query links. The Worker passes unrelated prefixes through to the origin. The weather feed, loading painting, icons and home page stay on WandiWeather. Keep the embedded viewer available for rollback until the Cloudflare version has been verified.

## Working on the viewer

`mise run dev` builds and serves the page. Run `mise run build` after edits and reload. Browsers and Cloudflare keep every file for good, because its address holds a hash of its contents. The scripts share one hash and each file of the model has its own, so a release that changes a script sends nobody the model again. [`valley.go`](../internal/valley/valley.go) writes the addresses into the page. Scripts find a model file through `manifest.files`, by its name in `web/model`.

The page needs WebGL2 with float render targets, and a real GPU. It picks its own detail level and keeps adjusting, and touch screens get smaller textures. The address keeps your place in the form `#east,north,height,bearing,tilt`. At 4 m or lower, links start on foot unless they end in `,fly`. Glide and Fly add this suffix automatically at low altitude so you reopen the view hovering. Add `?still` to stop the frame loop for screenshots. The viewer is available as `window.valley`.

**Tour** leaves the opening view above Mystic straight away. If you start within 10 m of a stop, the flight heads for the next one and returns to your starting stop on the next lap. From elsewhere, it heads for the first stop. The route skips viewpoints hidden in cloud. Press **Tour** again to stop.

Open **Scenes → Seasons** to change the foliage, paddocks and sunlight at your current viewpoint. The time strip keeps its weather and time of day. Choose **Today** to return to the calendar date. Simulated encounters, weather previews and Sunny practice use their own dates and restore your chosen season on exit.

Under **Scenes → Secret place**, choose **Save this view** to remember one camera position, direction and walking or flying mode. In a preview, **Save position** remembers the same details. **Visit** returns to that spot with the normal lens and current weather. To revisit a simulated encounter, copy the preview link. The bookmark stays in this browser for this site, including the port. If two tabs try to change it at once, the first save wins and the other tab shows the updated bookmark. Clearing site data removes it. Preview links omit your previous camera position. Choosing a destination during a preview starts the trip from your current viewpoint with the usual lens and weather. Starting a tour or launching the paraglider also ends the preview. Ordinary valley links still include the current viewpoint, so take care when sharing one.

Open **? → Help & settings** for the controls for your current mode. Switching guide tabs leaves your movement mode unchanged. Choose **Graphics detail** below the guide, or leave it on **Auto**. The **About** tab lists the data sources.

**Auto** starts at Medium. While the model loads, it measures how often the browser can deliver a frame. It aims for that rate between 30 and 60 FPS. It can recognise a switch to a slower screen after 60 regular intervals, provided the gaps cannot be explained by missed refreshes on the original screen. Every 20 frames, it steps down if the average frame time exceeds the target interval by more than 20%. A single pause counts for at most 60 ms. After a sustained run within 8% of the target or faster, it tries a higher setting. Repeated slowdowns at the same setting lengthen the wait before the next try.

On large displays, Auto at Low and Medium also reduces the size of the images used for temporal antialiasing and bloom. It keeps at least a 1920×1080 pixel budget when the display has that many pixels, then sharpens and draws at the full display size. Manual settings keep full-size filtering.

Press **F** to toggle the performance panel, or open `/valley?debug` to start with it visible. It averages FPS, time between frames and draw calls per frame over half a second, and resets when you switch tabs.

[`contact.js`](../internal/valley/web/js/contact.js) estimates how much skylight nearby surfaces block and traces the first half metre towards the Sun. It uses the depth of visible objects, so objects outside the frame cannot contribute. The effect fades out between 40 and 80 metres. The existing air pass samples these shadows, applies them to surfaces before adding haze and fog, and leaves the final smoothing to temporal antialiasing.

Try a [sunny paddock approach](https://wandiweather.com/valley?paraglide=practice#-143,3851,7.5,330,-7). Watch the gap close between the pilot and the shadow on the grass. Press V to look down from the harness. The fabric lets some light through, and the shadow softens with distance and fades between 55 and 120 metres above the ground.

[`shadows.js`](../internal/valley/web/js/shadows.js) projects the animated wing, lines and pilot along the Sun’s rays using the same projection code as the kangaroos. One extra draw fills a separate 512 × 512 depth map (256 × 256 on touch screens) so both can cast at once. On terrain the air pass keeps the stronger shadow where contact and cast shadows overlap. [`trees.js`](../internal/valley/web/js/trees.js) and [`meadow.js`](../internal/valley/web/js/meadow.js) apply the cast shadow to sunlight before adding skylight and any lamp light. In the [kangaroo paddock](https://wandiweather.com/valley?scene=roos), look for cooler grass in the shadow of each animal.

On final approach, watch both edges of the canopy shadow as it crosses the grass. [`post.js`](../internal/valley/web/js/post.js) keeps each patch of ground aligned with its previous position and remembers how much light the shadow blocked there. Where that amount changes, the new frame gets more weight. The grass behind the trailing edge should brighten as the wing moves on.

Below cloud base, [`wing.js`](../internal/valley/web/js/wing.js) uses the same cloud shadows as the ground. Inside cloud, each vertex samples the cloud still between it and the Sun. To check the transition, set `cover` to 1, `base` to 650 m, `thick` to 400 m, `density` to 0.045 and `high` to 0.35 in [`Air.setWeather`](../internal/valley/web/js/air.js). Compare heights above sea level. A wingtip at 651 m should still be shaded. With the Sun above the horizon, only the high cloud dims the beam at 1051 m, leaving 87.75% of it. The paddock stays in shade throughout. At sunset the ray from a wingtip towards the Sun can dip back into the deck, shading the wing even above cloud top.

From Mystic at `/valley#-1254,2380.5,115,350,-13`, look for regrowth on harvested slopes and shadow between pine crowns. [`ground.js`](../internal/valley/web/js/ground.js) varies the surface by land cover and fades the finer patterns as they shrink below a pixel. [`trees.js`](../internal/valley/web/js/trees.js) bakes crown shading and outward-facing normals into the existing distant tree pictures so the bright side follows the Sun. These patterns are simulated.

Look across the plantation edge at `/valley#-1203,2561,13,91,6`. [`grow.js`](../internal/valley/web/js/grow.js) varies how high the first branches start and how quickly the crown narrows on young and mature pines. [`forest.js`](../internal/valley/web/js/forest.js) adds patches of young pines beside plantations and wattles beside native forest. The simulated regrowth gets shorter toward clearings, with only low shrubs on pasture. Young pines outnumber narrow broadleaf trees by more than twenty to one in the survey, so the second young pine replaces one narrow broadleaf shape in the existing tree texture.

[`bounce.js`](../internal/valley/web/js/bounce.js) estimates the colour of light reflected onto nearby surfaces. The grid stores seasonal ground colour and the sunlight reaching each slope through ridge shadows and tree cover. The visible fraction of sky from the land cover map affects only the diffuse skylight. A ridge behind a sunlit slope can hide part of the sky while leaving the direct beam unchanged.

The grid covers the detailed valley in 20 m cells, or 40 m on touch screens (448 KiB). It takes one draw when the ridge shadows or seasonal map change. Clouds and wet ground affect the light every frame without rebuilding the grid. The terrain samples it at vertices to stay within the 16 fragment texture units guaranteed by WebGL 2.

The model grows the limbs and bark of each gum from a small set of tree shapes. Near the ground, [`roots.js`](../internal/valley/web/js/roots.js) uses the tree's position, height and crown width to grow branching roots over the slope and down cut banks. They leave patches of shade and leaf litter. Try the gums near the Chinese Swing Bridge at `/valley#-136,611,1.25,276,-17`. Walk away and come back to check that the same roots, fallen leaves and logs stay in place.

[`meadow.js`](../internal/valley/web/js/meadow.js) grows bracken, low shrubs and creekside runners among the grass. Moss and shelf fungi grow on some fallen logs. Underfoot, [`litter.js`](../internal/valley/web/js/litter.js) fits loose leaves, bark, twigs and small plants to the triangles of the ground. These details are generated from land cover and terrain. The viewer stops drawing the loose litter by 7 metres above ground, the logs by 20 and the roots by 30.

Most of the windsock paddock maps to soil. On soil, the same pattern guides the height of the grass and the colour between tufts. Open `/valley?paraglide=landing` and watch the patches pass under the pilot as the broad field markings fade. Press **R** to repeat and **V** to check the view from the harness.

Choose **Scenes → Landmarks → Chinese Swing Bridge** and walk towards the red gate. The gravel should continue up the ramp. Look down the deck: the wire grip should fade into the timber before the individual boards disappear. In rain, look for a break in the sheen at each joint.

[`creekbank.js`](../internal/valley/web/js/creekbank.js) samples the land cover, canopy and slope behind each bank independently. Along flowing streams, these samples and the width and fall of the channel guide the mix of sedges, ferns and blackberry thickets. On sunny lowland banks the canes can spread uphill through scrub. Some broadleaf trees by the water grow weeping crowns. These species are visual estimates. The trees keep their mapped positions and heights.

Up close, [`sedge.js`](../internal/valley/web/js/sedge.js) builds individual arching blades. Small pebbles collect on exposed gravel without affecting the current. Grass grows finer and shorter at the margins of both flowing streams and mapped dry gullies. Dry gullies stay dry.

[`current.js`](../internal/valley/web/js/current.js) maps the waterline of rocks, roots and fallen timber in a 64-metre square around the camera. As the patch moves, it reuses rock wakes in the overlap and paints the timber from the new bank geometry. The current splits around each rock and the wet parts of roots and main stems. Water can pass under a dry arch. Faster runs break into flecks of whitewater on the upstream face, with smaller ripples trailing downstream. Within 18 metres, a finer water mesh raises the crests. These effects approximate the current for display.

[`water.js`](../internal/valley/web/js/water.js) traces nearby reflections on the previous frame’s air sampling grid, then reads the colour from the resolved image. When Auto changes detail, it keeps the previous colour and distance images until the creek has drawn, so reflections continue across the switch. Outside the frame, after a camera jump and at a distance, the water uses the sky, canopy heights and terrain instead. Falling rain adds rings at close range.

The gusts that turn the leaves also ripple exposed water. In [Morses Creek](https://wandiweather.com/valley?scene=creeklife), follow the reflection of a bright patch of sky beside a rock. The bow wave stays against the rock while smaller crests travel through it. The reflection should tilt as each crest passes, including on the inside of a bend.

In [Thunderstorm](https://wandiweather.com/valley?scene=storm), look along the pub verandah and walk out past the posts. [`rain.js`](../internal/valley/web/js/rain.js) advances each drop by the distance it travels during the frame, so a change of wind turns the streaks without jumping them across the view. It projects nearby roof faces along the rain’s path, including the overhang beyond the walls. Wind can carry rain in under the windward eave and leave a dry strip beyond the opposite edge. When the wind turns, drops that already hit the roof stay gone. Look down until the roof leaves the frame. The shelter should stay in place. Repeat at Low detail and check for a flickering fringe along the posts as you turn.

Open **Scenes → Weather** to try simulated conditions at a preset time and place. Open `/valley?debug` for the full list of landmarks, habitats, views, animals and weather. Click the effect at the bottom to switch it on and off at the same time of day. **Reset view** brings you back to the starting point. **Exit** restores your previous view and timeline. **F** only toggles stats. To open a scene directly, use `/valley?scene=rays` for sunbeams, or replace `rays` with `mist`, `fog`, `clouds`, `gold`, `rain`, `wind`, `storm` or `night`. Existing `?debug=rays` links also show the performance panel.

**GPU** averages the browser's WebGL timer readings for up to ten sampled frames per second. This can exceed the interval between frames. Use it to compare GPU work across views and detail settings. A dash means the browser has no valid timing yet or does not support GPU timers.

**Window** is the view in CSS pixels. **Render** is the scene in actual pixels, after applying the screen's pixel ratio (up to 2×) and the detail setting. At Full, a 1280×800 view on a 2× screen renders at 2560×1600.

For repeatable comparisons, use the same view, time, window size and fixed detail level. To check motion, start **Tour** after a fresh load and watch the eight-second descent to the Chinese Swing Bridge. Compare the first approach with a later one to catch shaders that only compile on the first visit. Repeat with Auto and watch **Render** to see when it changes detail.

At every level, individual trees fade into the continuous canopy between 3.9 and 4.8 km. The viewer skips a group of distant trees only when the terrain hides the entire group, including the tallest crown and its motion in the wind. Hidden trees can still cast shadows. Nearby branches draw once, between the depth and colour passes for leaves.

To compare fixed High, keep both the window size and screen pixel ratio constant. A 1554×1023 window at 2× draws the scene at 2642×1739 and resolves it at 3108×2046 throughout the Tour. Check the approach to the bridge, the nine seconds from the bridge to Wandi Pub and the eleven seconds from the pub to the orchards separately. Run `node --test tools/valley/*.test.mjs` with Node 22.7+ to check the renderer and performance counters without a GPU.

For a repeatable GPU profile, use the **Clouds** test weather at 1 pm on 27 December and start each leg at the previous Tour stop. Warm up for twelve frames. Advance the Tour at 1/60 second per frame and alternate builds every twenty frames, reversing the order each time. Wait for GPU completion once per batch. This compares the same 540 and 660 camera positions even when one build is slower. Measure live FPS separately with animation frame timestamps and check how busy the GPU is between runs.

At the bridge, profile nearby trees and contact shadows. Over open ground, check terrain shading and the atmosphere separately. The ground shader skips the outer maps where the fine survey has full weight. Dry daylight also skips puddles and lamps. A one-bit land cover map lets the viewer skip whole strips of ferns and fallen wood where the shader would reject every plant. The margins account for how the shader scatters plants across cell boundaries.

On a clear day, start at `/valley#3800,-6700,2600,245,-54` and climb to 3400 m above ground. The forest below should stay continuous as the last individual trees fade. Both use the distance to the slope where the trees grow. When a pixel spans 9 m or more, the shader uses the average crown height from the terrain vertices. Try the climb at Low and Full to check the transition at different resolutions.

With a reversed depth buffer, the valley draws the ground after trees and buildings so their pixels can skip the cost of shading the terrain behind them. A strict depth test keeps objects visible where they touch the ground. With standard depth, distant hills can share a depth value, so the ground keeps its earlier place in the draw order. Check both paths when changing terrain rendering.

Browsers on Windows translate the shaders to Direct3D, whose compiler refuses some GLSL that other systems accept, such as writing to an array at a computed index or `textureLod` on a shadow map. Look at shader changes on Windows too.

[`three-entry.js`](../tools/valley/three-entry.js) lists the parts of three.js in use and how to rebuild the vendored bundle.

### Checking overlapping creek banks

Creek banks and bike trails use a quarter-metre grid near the camera. Where two reaches overlap, the edge of one bank must leave the neighbouring channel wet. To check the blend on the GPU, open `/valley?still` and run this in the console after `valley.loaded` becomes true. All four depth samples should be about 33 cm.

```js
const { THREE } = await import(document.querySelector('[href$="/gpu.js"]').href)
const { paint } = valley.ground
const x = 1889.26, z = 973.97
paint.update({ x, z })
const w = paint.windows[0], scale = paint.size / (2 * w.extent)
const pixel = d => Math.floor((d + w.extent / 2) * scale - 0.5)
const samples = new Uint16Array(16)
await valley.renderer.readRenderTargetPixelsAsync(paint.rt, pixel(x - w.x), pixel(z - w.z), 2, 2, samples, undefined, 1)
const depths = [2, 6, 10, 14].map(i => THREE.DataUtils.fromHalfFloat(samples[i]))
console.assert(depths.every(d => d > 0.25 && d < 0.42), depths)
```
