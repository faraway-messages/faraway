# Faraway

A tiny traveler wanders a world you choose and texts you from the road, in real time, over iMessage.

Text the number once and you meet your traveler: someone small, odd and new every time. Tell them what to pack (a rice ball, a broken umbrella, the last song you played) and where to go (anywhere, an invented realm, the world of a story you love). Then they leave, and you hear from them only when they have something to say: a market at dawn, a ferry that never came, a question about which road to take. Text them back whenever you like. Sometimes they are asleep or out of signal, and your message just says Delivered until they get somewhere with a connection. A trip takes a couple of days. They come home with a souvenir, remember where they have been, and want to go again.

Faraway runs on [Photon](https://photon.codes), which connects it to iMessage, and [Vercel Workflow](https://vercel.com/docs/workflow), which keeps each traveler's trip going for days, through restarts and redeploys.

## Make it yours

Photon asks for these settings when you deploy. You can change them later in your host's environment variables.

If you leave `OPENROUTER_API_KEY` blank on Vercel, Faraway uses your team's AI Gateway for the traveler's texts. The team needs a [valid payment method](https://vercel.com/docs/ai-gateway/getting-started) even for free credits. On Railway or locally, provide an OpenRouter or AI Gateway key.

If neither key is set on Railway, the agent stays online and replies with a setup reminder. Add `OPENROUTER_API_KEY` or `AI_GATEWAY_API_KEY` in the Railway service variables and redeploy.

| Variable | What it does |
| --- | --- |
| `WORLD` | Where trips take place: a real country, an invented realm, or the world of a book, game or show you love, in your own words (up to 4,096 characters). Empty means every trip invents a new world. Players can also ask for a world in chat before a trip. |
| `TRAVELER` | Who the traveler is, in your own words. Empty means each player meets someone new. |
| `PACE` | `relaxed` (a trip takes about two days), `brisk` (an afternoon) or `demo` (about ten minutes, for trying it out). Default `relaxed`. |
| `TIMEZONE` | Your IANA time zone, such as `America/Los_Angeles`, so the traveler sleeps when you do. Empty guesses it from your phone number's country code. |
| `POSTCARD_MODEL` | An [AI Gateway image model](https://vercel.com/ai-gateway/models?type=image), such as `recraft/recraft-v4.1-flash`, for pictures from the road: a postcard or two each trip, and a photo whenever a player asks for one, up to five pictures a trip (about one cent each). Empty sends text only. |
| `MODEL` | The AI Gateway model that writes the traveler's texts, or an OpenRouter model if you set `OPENROUTER_API_KEY`. Default `openai/gpt-5-mini`. |
| `AI_GATEWAY_API_KEY` | On Railway or locally, add an [AI Gateway key](https://vercel.com/docs/ai-gateway/authentication-and-byok) for postcards or if you don't use OpenRouter for texts. On Vercel, leave it blank to use your team's AI Gateway. |
| `OPENROUTER_API_KEY` | Sends the traveler's texts through [OpenRouter](https://openrouter.ai). Postcards still use AI Gateway. |

Photon fills in `PHOTON_PROJECT_ID`, `PHOTON_API_KEY`, `PHOTON_API_URL`, `PHOTON_WEBHOOK_SECRET` and `PHOTON_ALLOWED_USERS` for you.

## Who can play

On a shared iMessage line, only the numbers paired with the line can text it, and Photon puts them in `PHOTON_ALLOWED_USERS`. On a dedicated line, anyone who has the number can play, and every trip uses your model credits. To limit who can play there, set `PHOTON_ALLOWED_USERS` to a comma-separated list of phone numbers or emails.

## Run it yourself

You need Node.js 24 or later, a Photon project with an iMessage line, the [Photon CLI](https://photon.codes/docs/beta/cli/installation), and an AI Gateway or OpenRouter API key.

1. Install the dependencies:

   ```sh
   npm ci
   ```

2. Copy `.env.example` to `.env`. Fill in `PHOTON_PROJECT_ID`, and `AI_GATEWAY_API_KEY` or `OPENROUTER_API_KEY`. Create a project API key for `PHOTON_API_KEY`:

   ```sh
   photon project api-key create --name faraway --permission project:read --permission project:write --project <project-id>
   ```

3. Build and start the server:

   ```sh
   npm run build
   npm start
   ```

   It listens on port 3000, or on `PORT` if you set it. Trips are saved in `.workflow-data`, or in `WORKFLOW_LOCAL_DATA_DIR` if you set it, and pick up where they left off after a restart.

4. Photon delivers texts to `/photon/webhook`, so the server needs a public HTTPS address: your server's own, or a tunnel you trust in front of port 3000. Point a webhook at that address:

   ```sh
   photon project webhook create --name faraway --url https://<your-address>/photon/webhook --api-version 2026-07-01 --event message.received --project <project-id>
   ```

   Put the signing secret it prints in `PHOTON_WEBHOOK_SECRET`, then restart the server. Photon shows the secret only once.

5. Text the line from your phone and meet your traveler.

To run it in a container instead, build the `Dockerfile` and keep `/data` on a volume:

```sh
docker build -t faraway .
docker run --env-file .env -p 3000:3000 -v faraway-data:/data faraway
```

To try the story without Photon, play it in your terminal with only an AI key in `.env`. Time runs fast there: type `/skip` to jump to the traveler's next text, `/status` to see the trip, and `/quit` to stop.

```sh
npm run play
```

## License

[MIT](./LICENSE)
