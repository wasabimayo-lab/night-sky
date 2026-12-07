# night-sky

A night-sky theme (a "mod") for the Claude desktop app's Code tab. The chat sits on a charcoal sky with twinkling stars, a faint Milky Way, a mountain ridge and shooting stars. Every task Claude finishes links one more star of a real constellation, drawn from real star positions, magnitudes and spectral colors, and the sky you have built stays with you across chats and restarts.

Unofficial: made by an individual, not made or endorsed by Anthropic.

## Install

At the prompt of a Claude Code session in a terminal:

```
/plugin install night-sky --marketplace wasabimayo-lab/night-sky
```

Answer `y` to `Add marketplace?` and pick a scope (user). From a shell it is one line:

```
claude plugin install night-sky --marketplace wasabimayo-lab/night-sky
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `wasabimayo-lab/night-sky`, then Add plugin. Installed at the user scope, the sky is drawn in the desktop app's Code tab too.

## What you see

- **The night sky**: a charcoal sky with 230 stars that each twinkle to their own rhythm, a faint Milky Way, a mountain ridge and shooting stars. More shooting stars fall while Claude works.
- **The constellation journey**: each answer Claude finishes lights one more star of a real constellation, in its real place. When a constellation's last star lights, its lines draw one after another and fade slowly away, and its stars stay (other styles keep the lines: see Styles below). Positions, brightness (apparent magnitude) and color (spectral class) follow the real values. While Claude works, the star that comes next pulses slowly.
- **Dreams**: when every constellation of a sky is linked, the pole star flares and a gold star settles beside it. Finished constellations never leave; they stay as the next sky begins.
  - Northern sky: Orion, Cygnus, Cassiopeia, the Big Dipper, Ursa Minor
  - Spring sky: Bootes, Virgo, Leo
  - There are no summer, autumn or winter skies yet. For now 55 tasks finish both skies.
- **The month's constellation**: the zodiac constellation of the month takes its place in the upper left. It is linked by tasks too, and it goes first: until it is whole, each finished task links a star of it and the journey waits. Once whole it stays until the next constellation's month, and tasks link the journey again. It is counted apart from the journey's 55 tasks. In the months of a constellation the journey already has (Virgo, Leo) there is no separate one.
- **Real nights**: on the peak nights of the Quadrantids, Lyrids, Eta Aquariids, Perseids, Orionids, Leonids and Geminids, meteors pour from the shower's radiant. On Chilseok (the seventh night of the seventh lunar month, 2026 to 2033) a bridge of light joins Vega and Altair.

## Styles

How the constellations show is one of four styles. In each, one task is one star, and a finished constellation's starlight gathers at its middle and flies to the pole star, which brightens. Changing the style keeps the stars linked so far.

| Style | What it looks like |
| --- | --- |
| `All stars` | Every star of every constellation stands in its place, dim, from the start. Each task draws one line and lights that star |
| `By turn` | A constellation's stars appear, dim, one after another when the constellation before it is finished. After that each task draws one line and lights that star |
| `Stars only` (default) | Each task lights one star in its place, with no line. When a constellation's last star lights, its lines draw one after another, once, and fade slowly away while the starlight gathers and flies to the pole star. The stars stay |
| `Simple` | As `Stars only`, with the bright stars drawn smaller, and every constellation stays in one place: nothing moves when the sidebar or a side panel opens. There is no hazy band behind the chat either: the stars show behind it as they do everywhere else |

There are two ways to pick one: type the name, as in `/night-sky style stars only`, or open `/night-sky sim`, try the styles there, and press the save button. The plugin setting `style` holds the same value.

## Commands

| Type | What it does |
| --- | --- |
| `/night-sky` | Tells the progress so far and what is special about tonight |
| `/night-sky style [name]` | Tells the style, or with a name changes to it (`All stars`, `By turn`, `Stars only`, `Simple`) |
| `/night-sky sim` | Opens the simulator panel: buttons link stars one at a time or step back, play a finished constellation's or a dream's moment when you like, and try the styles without saving |
| `/night-sky preview work` | The sky as while Claude works, for about a minute |
| `/night-sky preview journey` | From an empty sky to the end, every task's moment in order (a star linked, a constellation finished, a dream reached); about 6 minutes, and `/night-sky` stops it |
| `/night-sky preview all` | The sky with every constellation linked, just before the last dream |
| `/night-sky preview final` | The sky after every task (a gold star for each dream reached) |
| `/night-sky preview constellation [name]` | One constellation being finished (orion, cygnus, cassiopeia, bigdipper, littledipper, bootes, virgo, leo) |
| `/night-sky preview dream` | A gold star settling when a sky is finished |
| `/night-sky preview star` | One star being linked |
| `/night-sky preview shower` / `chilseok` | The sky on a meteor shower's peak night, and on Chilseok |
| `/night-sky preview month [name]` | The month's constellation, whole (with no name, all twelve in turn) |

A preview does not change the saved progress.

## Good to know

- **Every chat shares the progress.** Whichever chat a task finishes in, a star is linked in the same sky (or in the month's constellation while that is being linked), and other chats show it within 30 seconds, or when their next task starts. A star's moment plays only in the chat whose task it was. When tasks in two chats finish at almost the same instant, one star may go uncounted.
- The constellations on the left follow the chat when the sidebar opens or closes (in every style but `Simple`). They stay where they last were while the app does not tell where the chat column is: from when Claude's answer ends with a question box with buttons until you send the next message. Just after entering a chat (2 to 3 seconds) and just after the app starts (about 20 seconds) the place is not known yet, so they are placed as if the sidebar were open and move once it is known.
- When a side panel opens on the right (in every style but `Simple`), the chat moves left, and the constellations on the right move left by twice as far, which is the panel's width; the ones on the left stay where they are. When the sidebar opens, the chat moves right, and the ones on the left follow it; the ones on the right stay. The app does not tell a theme where the panel or the sidebar is, so this is all worked out from where the chat is: with the sidebar and a panel both open, the right group moves the sidebar's width too little, and that much of it lies under the panel. Where the room beside the chat is too narrow for a group, part of it lies behind the chat.
- The background is drawn on the GPU at 30 frames a second. On a weak GPU the app draws it a little less sharp.
- The theme is made for a dark background.

## Files

- `hooks/register.tsx`: the theme's colors, the sky's picture (SVG), the commands, saving the progress
- `hooks/sky.ts`: the shader drawn over the background (clearing the stars behind the chat column, Cygnus, the pulse while Claude works)
- `hooks/journey.ts`: the constellations' stars and lines, and the count of progress
- `hooks/zodiac.ts`, `hooks/days.ts`: the months' constellations, the dates of meteor showers and Chilseok
- `hooks/*.test.ts(x)`: tests (`claude plugin test .`)
- `hooks/make-colors.js`, `hooks/make-colors.d.ts`: a helper that builds the theme's colors, copied as it is from Claude's mod authoring kit

## License

[MIT](LICENSE). `hooks/make-colors.js` and `hooks/make-colors.d.ts` are files that Claude's mod authoring kit provides to be copied into a mod; this repository's MIT license does not cover them.

Star positions, magnitudes and spectral classes are values from public astronomical data. Made with Claude Code.
