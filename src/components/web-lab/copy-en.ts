import type { WebLabCopy } from './copy';

export const WEB_LAB_EN: WebLabCopy = {
  css: {
    title: 'Add CSS one rule at a time',
    hint: 'Drag the slider to add one more CSS rule',
    url: 'gu-meal demo page (sample numbers)',
    browserLabel: 'A demo browser window',
    codeLabel: 'CSS added so far',
    none: 'No CSS yet. Press › to add the first rule',
    sliderLabel: 'How many CSS rules',
    fewer: 'One rule fewer',
    more: 'One rule more',
    card: {
      heading: 'Left for today',
      big: '1,240',
      unit: 'kcal',
      bars: ['Protein 72 / 100 g', 'Fiber 10 / 25 g'],
      button: 'Log a meal',
      link: 'All nutrients',
    },
    why: [
      'New font: swap the default serif for a clean sans',
      'Make it a card: white, padding, round corners, shadow',
      'Shrink the title and make it grey so the number stands out',
      'Make the number big. It is the star of the page',
      'Turn the list into progress bars, sized by --p in the HTML',
      'Make the button a purple gu-meal pill',
      'Drop the link underline and use the same purple',
    ],
    say: [
      [
        '0 rules.',
        'This is what a browser shows for bare HTML: a serif font (letters with little feet), black bullet points, a grey button, a blue underlined link. Everything is there. Nobody dressed it up.',
      ],
      [
        '1 rule.',
        'Just a new font, and the page stops looking like a school paper and starts looking like an app.',
      ],
      [
        '2 rules.',
        'Same content. Add a background, round corners and a shadow, and now it is a card.',
      ],
      [
        '3 rules.',
        'The title steps back into small grey text. Half of CSS is deciding what is big and what is small.',
      ],
      ['4 rules.', 'The number gets big, so it is the first thing your eyes land on.'],
      [
        '5 rules.',
        'The `style="--p:72%"` in the HTML did nothing before. Now CSS uses it as the length of the bar.',
      ],
      [
        '6 rules.',
        'The button becomes a pill. The real gu-meal buttons are exactly 44 px tall and this purple.',
      ],
      [
        '7 rules. Done.',
        'Not one word of the HTML changed. Slide back to 0 and compare: the skeleton (HTML) is the same, only the clothes (CSS) changed.',
      ],
    ],
  },
  route: {
    open: {
      title: 'Opening the site',
      hint: 'Press play to see how the iPhone gets the whole page',
      steps: [
        {
          edges: 'phone-gate',
          color: 'blue',
          tok: 'iPhone: front page, please',
          text: 'ShroomDog opens gu-meal on an iPhone. The phone asks Vercel (the cloud host for the site) for the front page.',
        },
        {
          pulse: 'gate',
          color: 'gold',
          tok: 'Login check: who are you?',
          text: 'Vercel’s login wall (`Deployment Protection`) checks that ShroomDog has signed in. No sign-in, nothing behind it.',
        },
        {
          edges: 'gate-stat',
          color: 'green',
          tok: 'Login check: go ahead',
          text: 'Checked. Go ahead. Static files are ready-made files sitting on the shelf: everyone who asks gets the same copy.',
        },
        {
          edges: '-gate-stat -phone-gate',
          color: 'green',
          tok: 'Static files: here is the recipe',
          text: 'The whole `index.html` goes to the iPhone, with the page’s code packed inside. A web page arrives as a recipe: the code itself. Whoever has it can read every line.',
        },
        {
          pulse: 'phone',
          color: 'gold',
          tok: 'iPhone: cooking',
          text: 'The iPhone follows the recipe and cooks up the screen. The gu-meal app also keeps this recipe on the phone: next time it opens the saved copy first and asks Vercel for a newer one in the meantime, so it opens almost instantly.',
        },
      ],
    },
    read: {
      title: 'Reading the latest data: /api/data',
      hint: 'Press play to see how data travels from GitHub to the iPhone',
      steps: [
        {
          edges: 'phone-gate gate-fn',
          color: 'blue',
          tok: 'Page: anything new?',
          text: 'The page knocks on the `/api/data` endpoint (a URL the back end opens for callers): “This is the version of the data I have. Is there a newer one?”',
        },
        {
          pulse: 'fn',
          color: 'gold',
          tok: 'Function: on it',
          text: 'Behind `/api/data` is a Function (Vercel’s docs call them Vercel Functions; they used to be Serverless Functions): a small piece of code that only runs on the server, never goes to the phone, and wakes up when someone knocks. The login was already checked at the door, so it gets straight to work.',
        },
        {
          edges: '-fn-vault',
          color: 'gold',
          tok: 'Env vars: borrow the key',
          text: 'Environment variables are the server’s safe. Keys are never written into the code. The Function takes the `GITHUB_TOKEN` key out of the safe.',
        },
        {
          edges: 'fn-github',
          color: 'gold',
          tok: 'Function: latest, please',
          text: 'With the key, the Function asks GitHub: what is the latest save (commit) in the private repo (the storage room for files)?',
        },
        {
          edges: '-fn-github',
          color: 'green',
          tok: 'GitHub: here you go',
          text: 'GitHub packs up the data and sends it back. While the Function is still awake, it keeps this version, so next time it does not download the whole thing again.',
        },
        {
          edges: '-gate-fn -phone-gate',
          color: 'green',
          tok: 'Function: your data',
          text: 'Only the data goes back to the iPhone. The key stays at Vercel. The numbers on screen update.',
        },
      ],
    },
    write: {
      title: 'Logging a meal in the app: /api/write',
      hint: 'Press play to see how a meal gets saved to GitHub',
      steps: [
        {
          edges: 'phone-gate gate-fn',
          color: 'blue',
          tok: 'Page: please save this',
          text: 'ShroomDog logs a meal on the page. The page sends it to the `/api/write` endpoint, where a Function takes it.',
        },
        {
          edges: '-fn-vault',
          color: 'gold',
          tok: 'Env vars: borrow the key',
          text: 'Same as before, the Function first takes `GITHUB_TOKEN` out of the safe.',
        },
        {
          edges: 'fn-github',
          color: 'gold',
          tok: 'Function: save this',
          text: 'The Function saves the meal to GitHub. Every save is one commit (a saved snapshot), and you can always go back to it.',
        },
        {
          edges: '-fn-github',
          color: 'green',
          tok: 'GitHub: saved',
          text: 'GitHub says “saved”. If someone changed this file just before the save (say Claude was editing the same meal), GitHub rejects it, and the Function reads the latest version and saves again, up to four tries.',
        },
        {
          edges: '-gate-fn -phone-gate',
          color: 'green',
          tok: 'Function: done',
          text: 'The iPhone gets the answer. The meal is saved.',
        },
      ],
    },
    claude: {
      title: 'Claude logs a meal: git push',
      hint: 'Press play to see how Claude logs a meal without going through Vercel',
      steps: [
        {
          edges: 'claude-github',
          color: 'red',
          tok: 'Claude: I will save it myself',
          text: 'ShroomDog sends Claude a photo of a meal. Claude writes it as a data file, checks the format, and saves it straight to GitHub (`git push`). Vercel plays no part in saving it.',
        },
        {
          edges: 'github-build',
          color: 'blue',
          tok: 'GitHub: something new',
          text: 'GitHub tells Vercel: there is a new commit.',
        },
        {
          pulse: 'build',
          color: 'gold',
          tok: 'Build: only data? Skip',
          text: 'Vercel runs a one-line check first: only the `data/` folder changed, the web page itself did not, so this build is cancelled. Vercel calls this setting the `Ignored Build Step`.',
        },
        {
          edges: 'phone-gate gate-fn fn-github',
          color: 'blue',
          tok: 'Page: anything new?',
          text: 'Next time ShroomDog opens the app, the page knocks on `/api/data` as usual.',
        },
        {
          edges: '-fn-github -gate-fn -phone-gate',
          color: 'green',
          tok: 'Function: one more meal',
          text: 'The meal Claude just logged shows up on screen.',
        },
      ],
    },
    deploy: {
      title: 'Shipping new code: the build',
      hint: 'Press play to see how a new version of the page is made',
      steps: [
        {
          edges: 'claude-github',
          color: 'red',
          tok: 'Claude: code is ready',
          text: 'Claude changes the page’s code, for example to tweak how the page works out the “7-day average sodium”. Only after every test passes does it go to GitHub.',
        },
        {
          edges: 'github-build',
          color: 'blue',
          tok: 'GitHub: new code',
          text: 'GitHub tells Vercel. This time the code changed, so no skipping.',
        },
        {
          pulse: 'build',
          color: 'gold',
          tok: 'Build: starting',
          text: 'Vercel runs gu-meal’s assembly script, which puts the page, the code that runs on it, and the font settings together into one `index.html`. This putting-together step is called the build.',
        },
        {
          edges: 'build-stat',
          color: 'green',
          tok: 'Build: new version on the shelf',
          text: 'The freshly made files go on the shelf. Anyone who asks for the front page from now on gets the new version.',
        },
        {
          pulse: 'phone',
          color: 'gold',
          tok: 'iPhone: see you next time',
          text: 'The first time the app opens, it still shows the old copy saved on the phone and quietly saves the new one. The second time, the new version appears.',
        },
      ],
    },
  },
};
