# Summaly for Cloudflare Workers

A fast, edge-based web page summarization API powered by **Cloudflare Workers**. Extract metadata, Open Graph tags, Twitter Cards, oEmbed players, and more from any URL at lightning speed.

Designed for Misskey.

## ✨ Features

- 🚀 **Edge-Native**: Runs on Cloudflare's global edge network for minimal latency
- 🔍 **Rich Metadata Extraction**: Open Graph, Twitter Cards, standard HTML metadata
- 🎬 **oEmbed Support**: Automatic player detection for YouTube, Vimeo, and more
- 🔌 **Built-in Plugins**: Specialized handlers for major platforms and services
- ⚠️ **Content Safety**: Automatic sensitive content detection
- 🌐 **CORS Enabled**: Ready for browser-based applications

## 🚀 Quick Start

### Deploy to Cloudflare Workers

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/jim60105/worker-summaly)

### Misskey Control Panel Settings

![Misskey Control Panel](https://github.com/user-attachments/assets/1391be0a-522d-4921-a5e5-efcef67006ff)

### Local Development

Run the development server with hot reload:

```bash
pnpm run dev
```

The API will be available at `http://localhost:8787`

## 🔌 Built-in Plugins

Worker Summaly includes **30 specialized plugins** for extracting metadata from popular platforms and services:

### Social Media & Communication

- **Twitter/X** - Enhanced metadata extraction for tweets
- **Threads** - Meta's Threads platform support, with a preview service as fallback
- **Instagram** - Posts, reels and stories through a preview service
- **Facebook** - Public posts, reels, videos and photos through a preview service
- **Bluesky** - Decentralized social network support
- **Misskey** - Japanese microblogging platform
- **Plurk** - Timeline-based social network
- **Weibo** - Chinese microblogging platform
- **ActivityPub** - Federated ActivityPub/Fediverse metadata for Mastodon, Pleroma, Lemmy, PeerTube, PixelFed, GoToSocial, Friendica, Hubzilla, and other federated networks

### Video & Streaming

- **YouTube** - Video metadata and player embedding
- **Twitch** - Live streaming platform with retry logic for cached responses
- **TikTok** - Short-form video content
- **Bilibili** - Chinese video sharing platform
- **Iwara** - Video sharing platform
- **Spotify** - Music and podcast streaming

### Content Platforms

- **Wikipedia** - Encyclopedia articles with API integration
- **Amazon** - Product page metadata extraction
- **Bahamut** - Taiwanese gaming and anime community (forum and home artworks)
- **PTT** - Taiwan's largest online forum
- **Komiflo** - Comic platform
- **E-Hentai** - Adult content platform
- **nHentai** - Adult content platform

### Art & Creative

- **Pixiv** - Japanese illustration community
- **Nijie** - Japanese art community

### E-commerce & Marketplaces

- **PChome** - Taiwanese e-commerce platform
- **DLsite** - Digital content marketplace
- **Booth** - Creator marketplace metadata via the Booth JSON API
- **Steam** - Valve's digital game distribution platform
- **Steam Workshop** - User-made content for Steam games

### Other Services

- **Branch.io** - Deep link resolution

> [!NOTE]
> Some plugins depend on third-party services, which see the URLs being previewed: `oginstagram.com` (Instagram), `facebed.com` (Facebook), `fixthreads.seria.moe` (Threads, only when Threads itself fails), `tnktok.com` (TikTok), `fxtwitter.com` and `vxtwitter.com` (Twitter/X), and `bskx.app` (Bluesky). Pixiv thumbnails are served by `i.pixiv.re`.

## 📖 API Documentation

### Endpoint

```http
GET /?url={target_url}&lang={language}&followRedirects={boolean}&operationTimeout={timeout}&responseTimeout={timeout}&contentLengthLimit={limit}&contentLengthRequired={boolean}&userAgent={agent}
```

### Query Parameters

| Parameter | Type     | Required | Description                                       | Default |
|-----------|----------|----------|---------------------------------------------------|---------|
| `url`     | string   | ✅       | The URL of the web page to summarize              | - |
| `lang`    | string   | ❌       | Accept-Language header value (e.g., `en`, `ja`)   | - |
| `followRedirects` | boolean | ❌  | Whether to follow redirects                       | true |
| `operationTimeout` | number | ❌  | Timeout of each request including its body, in milliseconds | 60000 (60s) |
| `timeout` | number   | ❌       | Alias of `operationTimeout`                       | - |
| `responseTimeout` | number | ❌   | Timeout until the response headers arrive, in milliseconds | - |
| `contentLengthLimit` | number | ❌ | Maximum response size in bytes              | 10485760 (10MB) |
| `contentLengthRequired` | boolean | ❌ | Require Content-Length header            | false |
| `userAgent` | string | ❌       | Custom User-Agent header. Ignored while `SUMMALY_USER_AGENT` is set | iPad Safari UA |

### Environment Variables

| Variable | Description |
|----------|-------------|
| `SUMMALY_USER_AGENT` | User-Agent for outgoing requests. It takes precedence over the `userAgent` query parameter, which Misskey always sends. Set to iPad Safari in `wrangler.jsonc`; remove it there to use the query parameter instead. |

Some plugins send a fixed User-Agent, because their site or API needs a specific one.

### Example Request

```bash
# Basic usage
curl "https://your-worker.workers.dev/?url=https://www.youtube.com/watch?v=dQw4w9WgXcQ"

# With timeout and content length limit
curl "https://your-worker.workers.dev/?url=https://example.com&timeout=5000&contentLengthLimit=1048576"

# With custom user agent (needs SUMMALY_USER_AGENT to be unset)
curl "https://your-worker.workers.dev/?url=https://example.com&userAgent=MyBot/1.0"

# Require Content-Length header
curl "https://your-worker.workers.dev/?url=https://example.com&contentLengthRequired=true"
```

### Response Format

```typescript
{
  title: string | null;
  icon: string | null;
  description: string | null;
  thumbnail: string | null;
  thumbnailStyle: 'summary' | 'summary_large_image' | null;
  sitename: string | null;
  player: {
    url: string | null;
    width: number | null;
    height: number | null;
    allow: string[];
  };
  sitename: string | null;
  sensitive: boolean;
  activityPub: string | null;
  fediverseCreator: string | null;
  url: string;
}
```

### Example Response

```json
{
  "title": "Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)",
  "icon": "https://www.youtube.com/s/desktop/014dbbed/img/favicon_32x32.png",
  "description": null,
  "thumbnail": "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
  "thumbnailStyle": "summary_large_image",
  "sitename": "YouTube",
  "player": {
    "url": "https://www.youtube.com/embed/dQw4w9WgXcQ?feature=oembed",
    "width": 200,
    "height": 113,
    "allow": [
      "autoplay",
      "clipboard-write",
      "encrypted-media",
      "fullscreen",
      "picture-in-picture"
    ]
  },
  "sensitive": false,
  "activityPub": null,
  "fediverseCreator": null,
  "url": "https://m.youtube.com/watch?v=dQw4w9WgXcQ"
}
```

### Additional Endpoints

#### Health Check

```bash
GET /health
```

Returns `{"status": "ok"}` with HTTP 200.

## 🧪 Testing

```bash
# Run unit tests (Workers runtime)
pnpm test

# Run Worker integration tests
pnpm test:worker

# Run all test suites
pnpm test:all

# Watch mode for development
pnpm test:watch
```

See [TESTING.md](TESTING.md) for comprehensive testing documentation.

## 🏗️ Project Structure

```text
src/
├── worker.ts          # Cloudflare Workers entry point
├── index.ts           # Core summaly() function
├── general.ts         # HTML parsing and metadata extraction
├── summary.ts         # TypeScript type definitions
├── iplugin.ts         # Plugin interface definition
├── plugins/           # Site-specific plugins
│   ├── index.ts       # Plugin registry
│   ├── amazon.ts      # Amazon products
│   ├── bahamut.ts     # Bahamut forum
│   ├── bilibili.ts    # Bilibili videos
│   ├── bluesky.ts     # Bluesky posts
│   ├── pixiv.ts       # Pixiv artworks
│   ├── steam.ts       # Steam games
│   ├── twitter.ts     # Twitter/X tweets
│   ├── wikipedia.ts   # Wikipedia articles
│   ├── youtube.ts     # YouTube videos
│   └── ...            # More plugins
└── utils/             # Utility functions
    ├── fetch.ts       # HTTP client wrapper
    ├── encoding.ts    # Character encoding handling
    ├── clip.ts        # Text truncation
    └── ...

test/
├── index.test.ts      # Core functionality tests (57 tests)
├── worker.test.ts     # Worker integration tests (7 tests)
├── plugins/           # Plugin-specific tests
│   ├── bahamut.test.ts
│   ├── booth.test.ts
│   ├── pixiv.test.ts
│   ├── twitter.test.ts
│   └── ...
├── fixtures/          # Embedded test fixtures
│   ├── html.ts
│   └── oembed.ts
└── utils/
    └── test-utils.ts  # Shared test utilities
```

## 📚 Documentation

- [AGENTS.md](AGENTS.md) - Detailed project documentation and coding standards
- [TESTING.md](TESTING.md) - Comprehensive testing guide
- [CHANGELOG.md](CHANGELOG.md) - Version history and changes

## 📄 License

<img src="https://github.com/user-attachments/assets/c361271f-f9e6-4372-af8d-c555432f40a7" alt="agplv3" width="300" />

[GNU AFFERO GENERAL PUBLIC LICENSE Version 3](./LICENSE)

This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License along with this program. If not, see <https://www.gnu.org/licenses/>.

## 🙏 Acknowledgments

- Original project: [misskey-dev/summaly](https://github.com/misskey-dev/summaly)
- Plugins inspired by:
  - [ermiana](https://github.com/canaria3406/ermiana)
  - [mei23/summaly](https://github.com/mei23/summaly)
  - [FxBilibili](https://github.com/cubewhy/fxbilibili)
  - [Tissue](https://github.com/shikorism/tissue)
- Underlying proxy:
  - [fxTikTok](https://github.com/okdargy/fxTikTok)
  - [FixThreads](https://github.com/seriaati/fixthreads)
  - [OGInstagram](https://oginstagram.com)
  - [facebed](https://facebed.com)
  - [FxEmbed](https://github.com/FxEmbed/FxEmbed)
  - [vxTwitter](https://github.com/dylanpdx/BetterTwitFix)
