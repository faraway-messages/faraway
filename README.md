# Faraway

A tiny traveler wanders a world you choose and texts you from the road, in real time, over iMessage.

Text the number once and you meet your traveler: someone small, odd and new every time. Tell them what to pack (a rice ball, a broken umbrella, the last song you played) and where to go (anywhere, an invented realm, the world of a story you love). Then they leave, and you hear from them only when they have something to say: a market at dawn, a ferry that never came, a question about which road to take. Text them back whenever you like. Sometimes they are asleep or out of signal, and your message just says Delivered until they get somewhere with a connection. A trip takes a couple of days. They come home with a souvenir, remember where they have been, and want to go again.

Faraway runs on [Photon](https://photon.codes), which connects it to iMessage, and [Vercel Workflow](https://vercel.com/docs/workflow), which keeps each traveler's trip going for days without a server.

## Make it yours

Every setting is optional. Photon asks for them when you deploy, and you can change them later in your host's environment variables.

| Variable | What it does |
| --- | --- |
| `WORLD` | Where trips take place: a real country, an invented realm, or the world of a book, game or show you love, in your own words (up to 4,096 characters). Empty means every trip invents a new world. Players can also ask for a world in chat before a trip. |
| `TRAVELER` | Who the traveler is, in your own words. Empty means each player meets someone new. |
| `PACE` | `relaxed` (a trip takes about two days), `brisk` (an afternoon) or `demo` (about ten minutes, for trying it out). Default `relaxed`. |
| `TIMEZONE` | Your IANA time zone, such as `America/Los_Angeles`, so the traveler sleeps when you do. Empty guesses it from your phone number's country code. |
| `POSTCARD_MODEL` | An [AI Gateway image model](https://vercel.com/ai-gateway/models?type=image), such as `recraft/recraft-v4.1-flash`, for pictures from the road: a postcard or two each trip, and a photo whenever a player asks for one, up to five pictures a trip (about one cent each). Empty sends text only. |
| `MODEL` | The language model, as an AI Gateway model ID. Default `openai/gpt-5-mini`. |
| `AI_GATEWAY_API_KEY` | Only off Vercel: an [AI Gateway API key](https://vercel.com/docs/ai-gateway/authentication-and-byok). On Vercel, the deployment signs in to AI Gateway by itself. |
| `OPENROUTER_API_KEY` | Optional. Sends model calls to [OpenRouter](https://openrouter.ai) instead, with `MODEL` as an OpenRouter model ID. Postcards still use AI Gateway. |

Photon fills in `PHOTON_PROJECT_ID`, `PHOTON_API_KEY`, `PHOTON_API_URL`, `PHOTON_WEBHOOK_SECRET` and `PHOTON_ALLOWED_USERS` for you.

## Who can play

On a shared iMessage line, Photon pairs your own number with the line, and only paired numbers can text it. On a dedicated line, anyone who has the number can play, and every trip uses your model credits. To limit who can play there, set `PHOTON_ALLOWED_USERS` to a comma-separated list of phone numbers or emails.

## License

[MIT](./LICENSE)
