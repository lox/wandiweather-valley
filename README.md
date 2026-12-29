# WandiWeather Valley

[Explore Wandiligong in 3D](https://wandiweather.com/valley). The browser renders the valley from survey data and live weather supplied by [WandiWeather](https://github.com/lox/wandiweather). This repository needs no station credentials or database.

With [mise](https://mise.jdx.dev/) installed, run `mise install`, then `mise run dev` and open `/valley` on the local Wrangler server. Run `mise run build` after editing the viewer. `mise run check` tests the export and simulator and runs a Cloudflare deployment dry run. It does not publish anything.

See [the viewer guide](docs/VALLEY.md) for controls, source credits, data licences and model rebuilds, and [sound credits](docs/VALLEY-SOUNDS.md) for the recordings. Keep private homes generic and rebuild generated files with `tools/valley` rather than editing `internal/valley/web/model` by hand.
