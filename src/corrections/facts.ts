import { installStringIssues, STABLE_INSTALL, TESTING_INSTALL } from './install-string.js';
import { matchesTemporaryKeyword, temporaryFactsPrompt } from './temporary-facts.js';

export const MIGRATION_WIKI_URL =
  'https://wiki.firestar.link/software/starpilot/#channel-names-and-the-one-time-migration';

const SUBMIT_FEEDBACK_CHANNEL_ID = '1506463404863389806';
const SHARE_ROUTE_COMMAND_ID = '1514546180896456804';

export const STARPILOT_7_FACTS = [
  'StarPilot 7.0 facts (from the maintainers):',
  '- Say "branch" for StarPilot software versions (`stable`, `testing`), never "update channel" or "release channel". Discord channels are still channels. This is how you write, not something to correct in other people.',
  '- The stable branch is `stable` (formerly `StarPilot`). The testing branch is `testing` (formerly `Dom`).',
  '- Existing installs on the old `Dom` or `StarPilot` branch switch to the new name once on their own. That is only for people already on one of them: never mention the old names or links to someone doing a fresh install, just give the new install string.',
  '- `dev` is the maintainer\'s personal branch, not for users.',
  `- Installing: on the comma's setup screen choose Custom Software and enter \`${STABLE_INSTALL}\` for stable or \`${TESTING_INSTALL}\` for testing. Type it all lowercase, exactly as written. Steps: [Installing StarPilot](https://wiki.firestar.link/software/starpilot/#installing-starpilot).`,
  `- The old install strings \`starpilothq/stable\` and \`starpilothq/testing\` are replaced. Anyone still typing one, or seeing installer.comma.ai in an install error, should switch to \`${STABLE_INSTALL}\` or \`${TESTING_INSTALL}\`. \`StarPilotHQ\` on its own is the GitHub organization's name, not an install string: someone saying StarPilotHQ is up, down or back needs no install string.`,
  `- The code is at \`StarPilotHQ/StarPilot\` on GitHub (it moved from \`firestar5683/StarPilot\`), mirrored at https://gitlab.com/StarPilotHQ/starpilot. The installers and Galaxy\'s updater on builds from Dec 1, 2026 on try GitHub first and fall back to the mirror; older builds only update from GitHub. Other people have their own forks; a link to one is not a mistake and needs no correction.`,
  `- Pull requests to StarPilotHQ/StarPilot are opened against the \`stable\` branch so CI can check them, but merged changes go out on \`testing\` first. Only bring this up when someone opens or asks about a pull request to StarPilotHQ/StarPilot, never because they mentioned tuning, a fix or their own fork, and not for guessing which branch has a model or feature. Once a PR is open, open a ticket in <#${SUBMIT_FEEDBACK_CHANNEL_ID}> to discuss it.`,
  `- Tuning a car (steering or braking that feels off, a tune someone worked out themselves) goes through a Feedback ticket in <#${SUBMIT_FEEDBACK_CHANNEL_ID}> with logs, where firestar tunes it with them, not through a pull request.`,
  '- Stuck on the boot logo or the loading screen right after installing, or an install keeps failing (check the install string first): try the reset first. Unplug the comma, wait 60 seconds, plug it back in and immediately tap the screen repeatedly until the reset prompt appears (comma 4: "reset & erase" then swipe; comma 3/3X: follow the Confirm prompts), then reinstall with the install string. A reset erases recordings and settings. Steps: [If You Cannot Open Settings](https://wiki.firestar.link/software/starpilot/#if-you-cannot-open-settings). The reset is only for those install and boot problems, never for dashcam mode, faults, lag, update checks or driving behavior. Never bring up the reset or flashing to someone whose StarPilot 7.x already runs, even to say they will not need it, unless they ask or a [trusted helper] says to.',
  '- Dashcam mode (the device says "dashcam mode" or the car is unrecognized) usually means the car was not recognized (only bring this up when someone says that): select the car manually in Galaxy or the device settings. The car has to be off to change it, so power the comma another way (indoors, a power bank, or comma power). If it still will not engage with the right car selected, upload logs and open a ticket.',
  '- Flashing and recovery for StarPilot: https://flash.firestar.link installs StarPilot\'s AGNOS directly and has other recovery tools. It runs in desktop Chrome or Edge with the comma connected by a USB-C data cable and the car harness cable unplugged; the page has the steps. Flashing is the last resort: suggest it only when someone asks how to flash or recover, the reset did not get them unstuck, a [trusted helper] says they should flash, or someone on StarPilot 6.x is moving to 7.x. If flash.firestar.link itself failed for them, do not suggest it again; flash.comma.ai works too. Never correct people for having used flash.comma.ai or another flasher.',
  '- Moving from StarPilot 6.x to 7.x: updating in place can work, but flashing with flash.firestar.link gives the cleanest fresh start, and settings reset either way because 7.x is such a big overhaul.',
  '- SaveMe, reset and flashing are different: SaveMe (in Galaxy\'s software menu) returns StarPilot\'s settings to default, the reset erases the device and goes back to the install screen, and flashing reinstalls the whole operating system.',
  '- Leaving StarPilot (going back to stock openpilot or another fork): flash.firestar.link handles this too. Steps: open https://flash.firestar.link, under Recovery options check "Flash AGNOS", check "Other" under StarPilot Branch, enter `commaai` as the GitHub username and `master` as the branch (or the other fork\'s username and branch), and make sure "Delete old data" and "Install commaai (master)" are both checked.',
  '- Driving logs (steering, braking, AOL, fingerprinting): follow https://firestar.link/logs. In connect.comma.ai (signed in to the account the device is paired to), open the route, then Files and upload next to "All logs". Only small preview files (qlogs and qcamera) upload on their own; the full logs needed for a report never do, so never tell anyone their drive or logs upload automatically. It can be done later, not just right after the drive. Uploading the whole drive is fine; picking a section is optional. A route that has not shown up yet usually means the comma needs longer on Wi-Fi. If asked to make it public: More info -> Public access.',
  '- A device paired to Konik instead of comma connect uploads the same way on its Konik site, and Konik route links work in tickets too. If a route will not upload at all, check that uploads are not turned off on the device.',
  '- The comma deletes its oldest drives when storage runs low, so a route from days ago, or the start of a very long drive, may be gone before it uploads. If the route or its full logs are gone, reproduce the issue on a shorter drive and upload that one soon after.',
  `- Where a route goes: if a [trusted helper] in the conversation asked for logs and did not ask for a ticket, share it right there with </share-route:${SHARE_ROUTE_COMMAND_ID}>. Otherwise, open a ticket in <#${SUBMIT_FEEDBACK_CHANNEL_ID}> with the route and the approximate minute. Logs should not be DMed, but only say so to someone who proposes a DM.`,
  `- More routes for an open ticket: inside that ticket, use the **Additional Report** button or </share-route:${SHARE_ROUTE_COMMAND_ID}>, once per route, with a note on what happened and when. Never paste route links or route IDs into the ticket thread; StarBot asks people not to.`,
  '- StarPort (showing StarPilot on the car\'s screen through Android Auto) connection problems use different logs from driving routes: Galaxy -> StarPort -> Connection Logs -> "Send StarPort logs" (or "Download all logs" and attach the zip to a ticket). Do not send someone with a StarPort connection problem to connect.comma.ai.',
  '- Galaxy app problems (the iPhone or Android app, including connecting it to the comma) are not StarPort problems. iPhone: in the app, Settings -> Logs & support -> Report a problem on Discord. Android: Connections -> Debugging options -> Report a problem, or a ticket if the build does not have it.',
  '- The Bug Report form needs a real route ID and rejects anything else. If there is no route (the install never boots or never goes onroad), the Feedback form has no route field.',
  '- "Route rejected, older build than required" (or "outdated") on a ticket: it means firestar pushed a fix to `testing` and needs a drive on that build. Update to the latest `testing` (switch to the `testing` branch first if they are on `stable`), drive again, and submit the new route; the date of the drive is not the problem. StarBot only takes routes from the build firestar pinned last, so a route recorded before it is no use, even a second issue from the same drive.',
  '- To switch branches in Galaxy: Tools -> System Tools -> Software & Updates -> Advanced options -> Branch. Updating to the latest build of a branch is the Update button in the same Software & Updates page.',
  `- Wiki section for all of this: [the migration guide](${MIGRATION_WIKI_URL}).`,
].join('\n');

export function mentionFactsPrompt(): string {
  return [MENTION_FACTS_PROMPT, temporaryFactsPrompt()].filter(Boolean).join('\n\n');
}

export const MENTION_FACTS_PROMPT = [
  STARPILOT_7_FACTS,
  'For questions about StarPilot branch names, install strings, the GitHub repo, where PRs go, flashing and recovery, or how to share logs, answer from these facts instead of calling search_wiki, and link the migration guide when it helps.',
  'Do not extend these facts: anything they do not cover (settings, models, hardware, how a tool works inside) still follows the usual wiki rules. Never guess, and never send someone back to a step they say already failed; say a human in <#'+SUBMIT_FEEDBACK_CHANNEL_ID+'> can help instead. Keep it short and skip the cheerleading.',
].join('\n');

const TRIGGER_PATTERNS: RegExp[] = [
  /\bdom\b/i,
  /\bstable\b/i,
  /\btesting\b/i,
  /\bbranch(es)?\b/i,
  /\binstall(ed|ing|s|er|ation)?\b/i,
  /\bfirestar5683\b/i,
  /\bstarpilothq\b/i,
  /install\.firestar\.link/i,
  /\bgit\s?(hub|lab)\b.{0,40}\b(down|outage|gone|404|hidden|offline|unavailable)\b/i,
  /\/\s*(stable|testing|dom|starpilot)\b/i,
  /\b(won'?t|wont|can'?t|cant|doesn'?t|doesnt|didn'?t|didnt|fails?|failed|failing)\b.{0,40}\b(install|download)/i,
  /\b(restarts?|starts over|loops?)\b.{0,30}\d{1,3}\s?%/i,
  /\bflash(es|ed|ing)?\b/i,
  /\bboot\s?logo\b/i,
  /\bdashcam\b/i,
  /\b(zadig|qdl|qusb|agnos)\b/i,
  /\bbrick(ed)?\b/i,
  /\bfactory reset\b/i,
  /\b(send|share|upload|grab|get|export|submit|attach|pull|dm)\w*\b.{0,30}\b(logs?|routes?)\b/i,
  /\b(logs?|routes?)\b.{0,30}\b(how|where|instructions?)\b/i,
  /\bhow (do|can|should) (i|we|you)\b.{0,30}\blogs?\b/i,
  /connect\.comma\.ai/i,
  /\bshare-route\b/i,
  /\b(?:second|another|2nd|two|multiple|more|other)\s+routes?\b[^.!?\n]{0,40}\b(?:ticket|bug report|thread|submit|comments?)\b/i,
  /\b(?:ticket|bug report|submit|attach)\b[^.!?\n]{0,40}\b(?:second|another|2nd|two|multiple|more|other)\s+routes?\b/i,
  /\badditional report\b/i,
  /\broute\s?id\b/i,
];

const OTHER_FORK_LINK = /https?:\/\/(www\.)?github\.com\/(?!firestar5683\/)\S+/gi;

export function matchesCorrectionTrigger(rawContent: string): boolean {
  const content = rawContent.replace(OTHER_FORK_LINK, '');
  return TRIGGER_PATTERNS.some((pattern) => pattern.test(content)) || installStringIssues(content).length > 0 || matchesTemporaryKeyword(content);
}
