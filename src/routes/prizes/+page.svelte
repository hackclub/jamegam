<script>
  // The prize shop: post-jam, post-approval prize picking. All the real rules
  // live server-side (+page.server.js decides the state, /api/shop/order
  // re-validates everything); this page is just the picker.
  //
  // Signed out (or signed in with nothing to pick: no submission, review
  // pending, shop closed) the same grids render as a browse-only prize list:
  // modals still open (info + store links, no order action), and the header
  // carries a one-line note saying why there's no picking - sign-in nudge,
  // "in review", or "shop closed". No submission gets no note at all: most
  // of those visitors are just browsing, not missing a submission.
  //
  // Pick flow: clicking any card opens a modal with a bit more info + the
  // order button (plus a button row per option group the item declares - size,
  // colour - which all have to be picked before it can be ordered; every order
  // shows its shipping address, since stickers + the patch ship physically
  // with every prize).
  // Indie games accumulate instead: add up to GAME_PICK_COUNT in their modals,
  // and the modal flips to an order-confirm step when the last one is added.
  // An existing (unlocked) order shows as a "your pick" block at the top with
  // the full grid below it for switching.
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { jiggle } from '$lib/actions/jiggle.js';
  import { rainbowBorder } from '$lib/actions/rainbowBorder.js';
  import { PRIZE_GAMES, PRIZE_STUFF, PRIZE_BRACKET, PRIZE_HD, GAME_PICK_COUNT, imgOf } from '$lib/prizes.js';
  import SIZES from '$lib/prize-sizes.json';
  import { variantValues, itemBlockedIn, countryIn, countryMatches, needsCustomsOk, pickWindowDays } from '$lib/shop.js';
  import { frameVars } from '$lib/frames.js';
  import Dust from '$lib/components/Dust.svelte';
  import { replaceState } from '$app/navigation';
  import TeenSignupBox from '$lib/components/TeenSignupBox.svelte';
  import TeenSignupPopup from '$lib/components/TeenSignupPopup.svelte';
  import { cleanRef, ITCH_PRIZE_REFS } from '$lib/signupref.js';

  let { data } = $props();

  // ---- teen signup (the box up top + the itch-only popup) ----
  // An itch jam page's prize links add ?ref=<slug>. Read it once, strip it
  // from the url (a reload or a shared link shouldn't re-open the popup), and
  // keep it to tag the signup. The popup opens only for a ref in
  // ITCH_PRIZE_REFS, only when signed out, and not again once dismissed here.
  const TEEN_SEEN = 'jg-teen-popup-seen';
  let teenRef = $state('');
  let teenPopup = $state(false);
  onMount(() => {
    const url = new URL(location.href);
    if (!url.searchParams.has('ref')) return;
    teenRef = cleanRef(url.searchParams.get('ref'));
    url.searchParams.delete('ref');
    // the router isn't up yet during this first mount; strip on the next tick
    setTimeout(() => {
      try {
        replaceState(url, {});
      } catch {}
    });
    let seen = false;
    try {
      seen = !!localStorage.getItem(TEEN_SEEN);
    } catch {}
    if (ITCH_PRIZE_REFS.includes(teenRef) && data.state === 'signedout' && !seen) teenPopup = true;
  });
  function closeTeen() {
    teenPopup = false;
    try {
      localStorage.setItem(TEEN_SEEN, '1');
    } catch {}
  }

  // the whole "instead of one thing" pool: the stuff and the winners bracket
  // both order as a single `prize`, so anything reading an order back has to
  // look in both.
  const PRIZE_ITEMS = [...PRIZE_STUFF, ...PRIZE_BRACKET];
  const VERIFY_URL = 'https://auth.hackclub.com/verifications/new';
  // the shirts: detailed landscape mockups, so they lead the stuff grid as
  // double-wide tiles side by side (a 156px prizemd_ sprite at 2x), and their
  // item modal gets the wide figure
  const FEATURED = ['sweatshirt', 'hcshirt', 'tshirt'];
  const WIDE_FIG = new Set(FEATURED);
  const FEATURED_ITEMS = FEATURED.map((src) => PRIZE_STUFF.find((p) => p.src === src)).filter(Boolean);
  const STUFF = PRIZE_STUFF.filter((p) => !WIDE_FIG.has(p.src));

  // ---- selection state (games accumulate; prizes order straight from the modal) ----
  let gamePicks = $state([]); // srcs, up to GAME_PICK_COUNT
  // per-item option picks (size, colour, ...): { [prize src]: { [group key]: choice } }.
  // Keyed by item so a hoodie colour can't leak onto a controller that doesn't
  // come in it.
  let optionPicks = $state({});
  let addressId = $state(null);
  let noStickers = $state(false); // "don't ship me any stickers!" - mail me nothing
  let showCountries = $state(false); // the "some countries" list in a prize's popup
  let modal = $state(null); // null | {kind:'item'|'game', p} | {kind:'games-confirm'|'address'}
  let modalEl = $state(null);
  let submitting = $state(false);
  let errorMsg = $state('');
  // the order endpoint said their HCA account is ineligible: no order was
  // placed, and the whole page swaps to the ineligible screen
  let ineligible = $state(false);
  let now = $state(Date.now()); // ticks every second for the deadline countdown
  // with an order in place the grids collapse behind a "change my pick" link
  let browsing = $state(false);

  if (data.order?.type === 'games') {
    gamePicks = data.order.games
      .map((name) => PRIZE_GAMES.find((g) => g.name === name)?.src)
      .filter(Boolean);
  }
  if (data.order?.type === 'prize') {
    const ordered = PRIZE_ITEMS.find((p) => p.name === data.order.prize);
    if (ordered) optionPicks[ordered.src] = { ...data.order.options };
  }
  if (data.order?.noStickers) noStickers = true;
  if (data.addresses?.length) {
    // an order keeps the address it was placed with; otherwise start on the primary
    const on = data.order?.address;
    const same = (a) => ['line1', 'postal', 'country'].every((k) => (a[k] || '') === (on[k] || ''));
    addressId = (
      (on && data.addresses.find(same)) ||
      data.addresses.find((a) => a.primary) ||
      data.addresses[0]
    ).id;
  }
  // fresh shopper: open on the shipping question, so every later modal can
  // skip the address picker entirely
  if (data.state === 'shop' && !data.locked && !data.order && data.addresses?.length) {
    modal = { kind: 'address' };
  }

  // the page behind the shipping popup keeps showing what was picked when it
  // opened, so the prizes don't jump around under it
  let before = $state.raw({ addressId, noStickers });
  function openAddress() {
    before = { addressId, noStickers };
    modal = { kind: 'address' };
  }
  const shown = $derived(modal?.kind === 'address' ? before : { addressId, noStickers });

  const findAddress = (id) => data.addresses?.find((a) => String(a.id) === String(id)) ?? null;
  const address = $derived(findAddress(shown.addressId));
  // some prizes are too pricey to source/ship to certain countries (see
  // blockCountries in prizes.js). Key off the chosen shipping address, falling
  // back to the primary/first so it's decided even before the address modal
  // opens. Server re-checks in /api/shop/order.
  const shipCountry = $derived(
    (address ?? data.addresses?.find((a) => a.primary) ?? data.addresses?.[0])?.country ?? ''
  );
  const blocked = (p) => itemBlockedIn(p, shipCountry);
  // anything they can't get goes to the end of the grid
  const stuff = $derived(
    browseOnly ? STUFF : [...STUFF.filter((p) => !blocked(p)), ...STUFF.filter(blocked)]
  );
  // the customs box, for prizes that ship from another country. A tick
  // counts for one prize + country, so changing either asks again.
  let customsTick = $state('');
  const customsKey = (p) => `${p.src}|${shipCountry}`;
  const needsCustoms = (p) => needsCustomsOk(p, shipCountry);
  const customsOk = (p) => customsTick === customsKey(p);
  const currentPrizeSrc = $derived(
    data.order?.type === 'prize' ? (PRIZE_ITEMS.find((p) => p.name === data.order.prize)?.src ?? null) : null
  );
  // for the quiet "(stickers ship from the US!)" on the sticker row (stickers come from HQ)
  const isAbroad = (country) => !countryMatches(country, ['us']);
  const abroad = $derived(isAbroad(shipCountry));
  // same, inside the shipping popup, for the address picked there
  const pickedCountry = $derived(findAddress(addressId)?.country ?? shipCountry);
  const orderedItem = $derived(PRIZE_ITEMS.find((p) => p.src === currentPrizeSrc) ?? null);
  const pickNames = $derived(gamePicks.map((s) => PRIZE_GAMES.find((g) => g.src === s)?.name).filter(Boolean));
  // do the accumulated game picks differ from what's already ordered?
  const gamesDirty = $derived(
    data.order?.type !== 'games' ||
      JSON.stringify([...pickNames].sort()) !== JSON.stringify([...data.order.games].sort())
  );
  const orderedSrcs = $derived(
    data.order?.type === 'games'
      ? data.order.games.map((n) => PRIZE_GAMES.find((g) => g.name === n)?.src).filter(Boolean)
      : currentPrizeSrc
        ? [currentPrizeSrc]
        : []
  );

  // ---- per-item options ----
  const picksFor = (p) => optionPicks[p.src] ?? {};
  const setOption = (p, g, choice) => {
    optionPicks = { ...optionPicks, [p.src]: { ...picksFor(p), [g.key]: choice } };
  };
  // every group answered with a real choice? the order button waits on this
  const optionsReady = (p) => (p.opts ?? []).every((g) => g.choices.includes(picksFor(p)[g.key]));
  // picks identical to what's already ordered, i.e. nothing left to update
  const optionsMatchOrder = (p) =>
    (p.opts ?? []).every((g) => picksFor(p)[g.key] === data.order?.options?.[g.key]);
  // "L, navy" for the your-pick card
  const orderedVariant = $derived(
    data.order?.type === 'prize'
      ? variantValues(PRIZE_ITEMS.find((p) => p.name === data.order.prize), data.order.options)
      : ''
  );

  function openModal(p) {
    showCountries = false;
    errorMsg = '';
    modal = { kind: p.game ? 'game' : 'item', p };
  }
  function closeModal() {
    if (!submitting) modal = null;
  }
  function addGame(p) {
    if (gamePicks.length >= GAME_PICK_COUNT || gamePicks.includes(p.src)) return;
    gamePicks = [...gamePicks, p.src];
    // the last slot filled: flip straight into the confirm step
    modal = gamePicks.length === GAME_PICK_COUNT ? { kind: 'games-confirm' } : null;
  }
  function removeGame(p) {
    gamePicks = gamePicks.filter((s) => s !== p.src);
    modal = null;
  }
  // "nevermind": drop the in-progress game picks back to whatever's ordered
  function nevermindGames() {
    gamePicks =
      data.order?.type === 'games'
        ? data.order.games.map((n) => PRIZE_GAMES.find((g) => g.name === n)?.src).filter(Boolean)
        : [];
  }

  // the 2x-pixel-grid art where it exists (big spots only - the grid stays 1x)
  const hdSrc = (x) => {
    const art = imgOf(x);
    return `/assets/${PRIZE_HD.has(art) ? 'prizehd_' : 'prize_'}${art}.png`;
  };

  // an image's own size, for holding its space until it loads
  const sizeOf = (file) => {
    const [width, height] = SIZES[file] ?? [];
    return { width, height };
  };
  const figStyle = (src) => {
    const { width: w, height: h } = sizeOf(src.slice('/assets/'.length, -'.png'.length));
    return w ? `--w:${w}px;aspect-ratio:${w}/${h}` : '';
  };

  // a stable "random" tilt per prize for the your-pick card (hash of the src,
  // so it doesn't reshuffle on hydration or reload)
  function rotOf(s) {
    let h = 0;
    for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
    return (((h % 9) + 9) % 9) - 4; // -4..4 deg
  }

  // "the prize shop will close in [3 days, 2 hours, 5 minutes and 12 seconds]!"
  // (null closesAt = they haven't been DMed, so there's no clock to render)
  const countdown = $derived.by(() => {
    if (!data.closesAt) return '';
    const s = Math.max(0, Math.floor((Date.parse(data.closesAt) - now) / 1000));
    const unit = (n, w) => `${n}\u00a0${w}${n === 1 ? '' : 's'}`; // "3 hours" never splits
    const parts = [];
    if (s >= 86400) parts.push(unit(Math.floor(s / 86400), 'day'));
    if (s >= 3600) parts.push(unit(Math.floor((s % 86400) / 3600), 'hour'));
    parts.push(unit(Math.floor((s % 3600) / 60), 'minute'));
    parts.push(unit(s % 60, 'second'));
    return parts.length > 1
      ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
      : parts[0];
  });

  // "steampowered.com" from a store href, for the check-it-out line. The label
  // can't wrap (the out-arrow has to stay glued to the last letter), so an
  // overlong host would scroll the modal sideways - game-makers-toolkit
  // .creator-spring.com is 38 characters. Past MAX_DOMAIN we drop leading
  // subdomain labels until it fits, never below the last two: informative ones
  // like kenney.itch.io and magazine.hackclub.com are short enough to survive.
  const MAX_DOMAIN = 26;
  function domainOf(href) {
    try {
      let host = new URL(href).hostname.replace(/^www\./, '').replace(/^store\./, '');
      let parts = host.split('.');
      while (host.length > MAX_DOMAIN && parts.length > 2) {
        parts = parts.slice(1);
        host = parts.join('.');
      }
      return host;
    } catch {
      return href;
    }
  }

  async function placeOrder(body) {
    if (submitting) return;
    submitting = true;
    errorMsg = '';
    try {
      const res = await fetch('/api/shop/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const out = await res.json().catch(() => ({}));
      if (out.ineligible) {
        modal = null;
        ineligible = true;
        scrollTo({ top: 0 });
        submitting = false;
        return;
      }
      if (!res.ok || !out.ok) throw new Error(out.error || 'something went wrong. try again?');
      // committing to a prize drops any in-progress game picks (and vice versa
      // the games order simply becomes the pick)
      if (body.type === 'prize') gamePicks = [];
      modal = null;
      browsing = false; // collapse the grids back behind "change my pick"
      await invalidateAll(); // re-pull the order so the "your pick" block reflects it
      scrollTo({ top: 0, behavior: 'smooth' }); // the result lands at the top
    } catch (e) {
      errorMsg = e.message;
    }
    submitting = false;
  }
  const orderPrize = (p) =>
    placeOrder({
      type: 'prize',
      prize: p.src,
      options: picksFor(p),
      addressId,
      noStickers,
      customsOk: customsOk(p)
    });
  const orderGames = () => placeOrder({ type: 'games', games: gamePicks, addressId, noStickers });

  // closing the shipping modal: with an order already placed, re-save it so
  // the new address/no-physical choice actually lands on the order
  async function confirmAddress() {
    if (!data.order) {
      modal = null;
      return;
    }
    await placeOrder(
      data.order.type === 'games'
        ? { type: 'games', games: orderedSrcs, addressId, noStickers }
        : {
            type: 'prize',
            prize: currentPrizeSrc,
            options: data.order.options,
            addressId,
            noStickers
          }
    );
  }

  // the browse-only states: everyone who can't (or can't yet) pick still gets
  // the full prize list, with a context line up top instead of a dead-end
  // panel. Only rejected / noaddress / error stay panel-only.
  const browseOnly = $derived(
    ['signedout', 'nosubmission', 'pending', 'awaitingdm', 'closed'].includes(data.state)
  );

  // panel-only states hold a paragraph or two; centre those vertically. The
  // pick UI and the browse list are a normal top-to-bottom document scroll.
  const slim = $derived(ineligible || (data.state === 'shop' ? !!data.locked : !browseOnly));

  // the bracket section only renders for winners; this still guards the modal
  // in case a bracket prize is opened some other way.
  const bracketLocked = $derived(!browseOnly && !data.winner);

  // "june", from the shop's jam label ('2026-06') - for copy, instead of the raw label
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const jamMonth = $derived(MONTHS[(parseInt(data.jam?.split('-')[1], 10) || 0) - 1] ?? data.jam);

  // edge doodles, a different scatter per page state (same recipe as the
  // landing EdgeDoodles: ink-recolored, faint, pinned near the viewport edges).
  // top is % of the viewport, edge/w are px (scaled by --scale in the CSS).
  const DOODLES = {
    // the tall browse pages (signed out or signed in with nothing to pick)
    browse: [
      { src: 'dino', side: 'left', top: '12%', edge: -70, w: 300 },
      { src: 'duck', side: 'right', top: '40%', edge: -60, w: 240 },
      { src: 'star', side: 'left', top: '64%', edge: -60, w: 260 },
      { src: 'fries', side: 'right', top: '86%', edge: -50, w: 200 }
    ],
    rejected: [
      { src: 'jester', side: 'right', top: '30%', edge: -70, w: 260 },
      { src: 'fish', side: 'left', top: '58%', edge: -40, w: 220 }
    ],
    noaddress: [
      { src: 'antenna', side: 'left', top: '10%', edge: -100, w: 340 },
      { src: 'duck', side: 'right', top: '70%', edge: -60, w: 240 }
    ],
    error: [
      { src: 'face', side: 'right', top: '30%', edge: -180, w: 420 },
      { src: 'antenna', side: 'left', top: '72%', edge: -90, w: 300 }
    ],
    shop: [
      { src: 'present', side: 'left', top: '20%', edge: -70, w: 300 },
      { src: 'hackclub', side: 'right', top: '44%', edge: -10, w: 300 },
      { src: 'star', side: 'left', top: '66%', edge: -60, w: 260 },
      { src: 'dog', side: 'right', top: '86%', edge: -80, w: 320 }
    ],
    summary: [
      { src: 'present', side: 'left', top: '22%', edge: -75, w: 280 },
      { src: 'dino', side: 'right', top: '68%', edge: -85, w: 300 }
    ]
  };
  const doodles = $derived(
    DOODLES[
      data.state === 'shop' ? (data.locked ? 'summary' : 'shop') : browseOnly ? 'browse' : data.state
    ] ?? []
  );

  // each card gets one of the 3 lumpy hover skins, re-rolled every page load.
  // Assigned client-side only (random would mismatch SSR); pre-JS they all
  // fall back to variant a.
  let hoverVar = $state({});
  onMount(() => {
    const v = {};
    for (const p of [...PRIZE_STUFF, ...PRIZE_GAMES, ...PRIZE_BRACKET])
      v[p.src] = 'abc'[Math.floor(Math.random() * 3)];
    hoverVar = v;

    const tick = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(tick);
  });

  // focus the dialog when it opens (so esc + tabbing start inside it)
  $effect(() => {
    if (modal && modalEl) modalEl.focus();
  });
</script>

<svelte:head>
  <title>prizes - jame gam</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<svelte:window onkeydown={(e) => e.key === 'Escape' && closeModal()} />

<main class="page" class:slim>
  <!-- faint edge doodles, same recipe as the landing page's EdgeDoodles layer:
       recolored to ink, pinned near the viewport edges, faint - and fainter
       once the screen is narrow enough that they'd crowd the centre column
       (media query here instead of EdgeDoodles' JS geometry test). The layer
       lives inside .page and spans its full height, so the doodles' --top %
       distributes them down the whole document, exactly like the landing. -->
  <div class="shop-doodles" aria-hidden="true">
    {#each doodles as d (d.src)}
      <span class="ed {d.side}" style="--top:{d.top}; --edge:{d.edge}px; --w:{d.w}px;">
        <img src="/assets/doodle_{d.src}.png" alt="" />
      </span>
    {/each}
  </div>

  <!-- ambient dust motes, same full-bleed breakout as the doodle layer -->
  <div class="shop-dust" aria-hidden="true"><Dust /></div>

  {#if ineligible}
    <section class="panel boxed">
      {@render boxFrame()}
      <p class="lede">
        sorry, your hack club account isn't eligible for prizes, so we can't send you a prize. if
        you think that's a mistake, reach out to
        <a href="mailto:auth@hackclub.com">auth@hackclub.com</a>.
      </p>
    </section>
  {:else if browseOnly}
    <!-- the browse list: full grids for everyone without a pick to make, with
         a one-line note in the header saying where they stand (the modals
         drop their order buttons too) -->
    <header class="head sunk">
      <!-- underlineBrush: the landing line is 4 art-px under 40px type; keep the
           thickness proportional to this 64px title (4 * 64/40) -->
      <h1 class="txt title big" use:jiggle={{ underlineBrush: 6.4 }}>prizes</h1>
      <p class="lede center intro2">
        along with every prize, you'll be shipped stickers!
      </p>
    </header>
    <!-- the prize box: where this visitor stands, under the header. Signed
         out it's the teen signup (+ a quiet sign-in); signed in, the
         in-review / closed notes. No submission has nothing to say, so no box.
         (Naming the newest shop cycle to a signed-out visitor reads stale once
         the homepage has moved on, so they get no cycle line.) -->
    {#if data.state !== 'nosubmission'}
      <section class="pbox">
        {@render boxFrame()}
        {#if data.state === 'closed'}
          <p class="pbox-note">
            the {jamMonth} prize shop has closed and you never picked your prize! post in
            #jame-gam-help and we'll sort you out.
          </p>
        {:else if data.state === 'pending'}
          <p class="pbox-note">
            your {jamMonth} submission is in, but hasn't been reviewed yet! you'll get a DM once
            it's approved, then you can come back and pick :)
          </p>
        {:else if data.state === 'awaitingdm'}
          <!-- deliberately does NOT say they were approved: a reviewer's yes still
               has to clear the spotcheck, and a first-pass approval we later walk
               back is worse than saying nothing. reads as in-review, which is true. -->
          <p class="pbox-note">
            your {jamMonth} submission is in and being reviewed! you'll get a slack DM once it's
            approved, then you'll have {pickWindowDays(data.jam)} days to pick your prize :)
          </p>
        {:else if data.state === 'signedout'}
          {#if data.authError}
            <p class="err">that sign-in didn't go through, give it another try!</p>
          {/if}
          <TeenSignupBox ref={teenRef} />
        {/if}
      </section>
    {/if}
    {@render prizeGrids()}
  {:else if data.state === 'rejected'}
    <section class="panel boxed">
      {@render boxFrame()}
      <p class="lede">
        we couldn't approve your submission this time, so there's no prize pick here. if that seems
        wrong, post in #jame-gam-help and we'll take another look!
      </p>
    </section>
  {:else if data.state === 'noaddress'}
    <section class="panel boxed addr-need">
      {@render boxFrame()}
      <p class="lede">
        your game{data.gameTitles.length ? ` "${data.gameTitles[0]}"` : ''} is approved! before you
        can pick a prize, you need to set your mailing address on
        <a href="https://auth.hackclub.com/addresses" target="_blank" rel="noopener">auth.hackclub.com/addresses</a>
      </p>
      <p class="lede">once it's set, come back and sign in again so we can grab it fresh.</p>
      <a class="go" href="/api/auth/login?flow=shop">i added it, check again</a>
    </section>
  {:else if data.state === 'error'}
    <section class="panel boxed">
      {@render boxFrame()}
      <p class="lede">something broke on our end! refresh to try again, or ask in #jame-gam.</p>
    </section>
  {:else if data.state === 'shop'}
    {#if data.locked}
      <!-- locked order: the rainbow your-pick card, read-only (no address
           link, no change-my-pick). a canceled order collapses to one line. -->
      {#if data.order.status === 'canceled'}
        <section class="panel boxed">
          {@render boxFrame()}
          <p class="lede">
            your order for {jamMonth} was cancelled, post in #jame-gam-help if that sounds wrong!
          </p>
        </section>
      {:else}
        <section class="picked">
          <div class="picked-card" class:stack={orderedSrcs.length > 1}>
            <div
              class="picked-border rainbow-box"
              use:rainbowBorder={{ bleed: 8, notch: false }}
              aria-hidden="true"
            ></div>
            <div class="picked-fig" class:multi={orderedSrcs.length > 1}>
              {#each orderedSrcs as src (src)}
                <span class="pk-sq" style="--rot:{rotOf(src)}deg">
                  <img src={hdSrc(src)} alt="" />
                </span>
              {/each}
            </div>
            <div class="picked-info">
              <p class="picked-label">your pick:</p>
              <p class="picked-name">
                {data.order.type === 'games'
                  ? data.order.games.join(', ')
                  : data.order.prize + (orderedVariant ? ` (${orderedVariant})` : '')}
              </p>
              <p class="fine">
                ships to: {data.order.address.line1}{data.order.address.line2
                  ? `, ${data.order.address.line2}`
                  : ''}, {data.order.address.city}{data.order.address.region
                  ? `, ${data.order.address.region}`
                  : ''}
                {data.order.address.postal}, {data.order.address.country}
              </p>
              <p class="fine">
                {data.order.status === 'fulfilled'
                  ? `your prize for ${jamMonth} has been marked as fulfilled!`
                  : data.order.status === 'processing'
                    ? `your prize for ${jamMonth} is being fulfilled!`
                    : `the shop for ${jamMonth} has closed!`}
              </p>
            </div>
          </div>
          {#if data.order.idvHeld}{@render heldBanner()}{/if}
        </section>
      {/if}
    {:else}
      <!-- ===== the pick UI (whole page scrolls; nothing sticky) ===== -->

      <!-- the title always leads, ~1/8 down the first screen -->
      <header class="head sunk">
        <h1 class="txt title big" use:jiggle={{ underlineBrush: 6.4 }}>prizes</h1>
        <p class="lede center intro2">
          along with every prize, you'll be shipped stickers!
        </p>
      </header>

      <!-- the prize box, nothing picked yet: the clock (only someone whose
           prize DM has gone out has one) + where it ships. Once there's an
           order, the box is the rainbow your-pick card below instead. -->
      {#if !data.order && (data.closesAt || address)}
        <section class="pbox left">
          {@render boxFrame()}
          {#if data.closesAt}
            <p class="pbox-note countdown">
              {@render timeLeft()}
            </p>
          {/if}
          {#if address}
            <p class="ship-note">
              {#if !shown.noStickers}shipping to{/if}
              <button class="addr-edit" type="button" onclick={openAddress}>
                {@render withIcon(
                  shown.noStickers ? 'not shipping you any stickers' : `${address.line1}, ${address.city}`,
                  'pencil'
                )}
              </button>
            </p>
          {/if}
        </section>
      {/if}

      {#if data.order}
        <!-- existing order: a rainbow-bordered card between the header and the
             grid (the landing prizes box, minus the title notch) -->
        <section class="picked">
          <div class="picked-card" class:stack={orderedSrcs.length > 1}>
            <div
              class="picked-border rainbow-box"
              use:rainbowBorder={{ bleed: 8, notch: false }}
              aria-hidden="true"
            ></div>
            <div class="picked-fig" class:multi={orderedSrcs.length > 1}>
              {#each orderedSrcs as src (src)}
                <span class="pk-sq" style="--rot:{rotOf(src)}deg">
                  <img src={hdSrc(src)} alt="" />
                </span>
              {/each}
            </div>
            <div class="picked-info">
              <p class="picked-label">your pick:</p>
              <p class="picked-name">
                {data.order.type === 'games'
                  ? data.order.games.join(', ')
                  : data.order.prize + (orderedVariant ? ` (${orderedVariant})` : '')}
              </p>
              <p class="fine">
                {#if !shown.noStickers}ships to:{/if}
                <button class="addr-edit" type="button" onclick={openAddress}>
                  {@render withIcon(
                    shown.noStickers
                      ? 'not shipping you any stickers'
                      : `${data.order.address.line1}, ${data.order.address.city}, ${data.order.address.country}`,
                    'pencil'
                  )}
                </button>
              </p>
              {#if browsing}
                <p class="fine">you can switch your pick below before we get around to fulfilling it ;)</p>
              {/if}
              {#if data.closesAt}
                <p class="fine">{@render timeLeft()}</p>
              {/if}
            </div>
          </div>
          {#if data.order.idvHeld}{@render heldBanner()}{/if}
          {#if !browsing}
            <button class="go picked-change" type="button" onclick={() => (browsing = true)}>
              {@render withIcon('change my pick', 'chevron')}
            </button>
          {/if}
        </section>
      {/if}

      {#if !data.order || browsing}
        {@render prizeGrids()}
      {/if}
    {/if}
  {/if}

  {#if data.state === 'noaddress' && data.closesText}
    <p class="deadline">
      if you participated in <span class="jam-name">{data.jamName}</span>, you have until
      {data.closesText} to select your prize!
    </p>
  {/if}
  {#if data.me}
    <p class="who-bottom">
      signed in as {data.me.email}
      <a class="keep" href="/api/auth/logout">sign out</a>
    </p>
  {/if}
</main>

<!-- the icon stays on the same line as the last word, however the text wraps -->
{#snippet withIcon(text, icon)}
  {@const cut = text.trimEnd().lastIndexOf(' ') + 1}{text.slice(0, cut)}<span class="keep"
    >{text.slice(cut).trimEnd()}<img class={icon} src="/assets/{icon}.png" alt="" /></span
  >
{/snippet}

<!-- the hidden copy has the widest digits, so the line (and the box around it)
     doesn't change size as it ticks -->
{#snippet timeLeft()}
  <span class="cd">
    <span class="off" aria-hidden="true">the prize shop will close in {countdown.replace(/\d+/g, '00').replace(/(day|hour|minute|second)\b/g, '$1s')}!</span>
    <span>the prize shop will close in <span class="cd-time">{countdown}</span>!</span>
  </span>
{/snippet}

<!-- both labels share one spot, so the button doesn't shrink while it saves -->
{#snippet busyLabel(label, busy)}
  <span class="swap">
    <span class:off={submitting}>{label}</span>
    <span class:off={!submitting}>{busy}</span>
  </span>
{/snippet}

{#snippet customsBox(p)}
  <button
    class="addr-row customs"
    class:on={customsOk(p)}
    type="button"
    role="checkbox"
    aria-checked={customsOk(p)}
    onclick={() => (customsTick = customsOk(p) ? '' : customsKey(p))}
  >
    <span class="mark" aria-hidden="true"></span>
    <span>i understand this prize ships from {p.shipsFrom} and that hack club can't cover customs</span>
  </button>
{/snippet}

<!-- the prize box's frame: the your-pick card's hand-drawn outline
     (use:rainbowBorder), filled flat light gray instead of rainbow -->
{#snippet boxFrame()}
  <div class="pbox-frame rainbow-box gray" use:rainbowBorder={{ bleed: 8, notch: false }} aria-hidden="true"></div>
{/snippet}

<!-- the IDV hold: their order is in, but it ships only once Hack Club Auth
     says they're verified (the cron or the next sign-in releases it). Copy is
     Augie's, verbatim. "i verified, check again" (and "check my status" on the
     pending variant) is a fresh shop sign-in, which carries the new status and
     releases the order on the spot. -->
{#snippet heldBanner()}
  <div class="held">
    {#if data.order.idvStatus === 'pending'}
      <p class="lede">
        your selection has been recorded! your hack club identity verification is still being
        reviewed, so there's nothing you need to do right now.
      </p>
    {:else}
      <p class="lede">
        your selection has been recorded! one more step before you can get it: you need to verify
        your identity with hack club. it only takes a few minutes at
        <a href={VERIFY_URL} target="_blank" rel="noopener"><strong>auth.hackclub.com/verifications/new</strong></a>
      </p>
    {/if}
    <p class="lede">
      once you're verified, your prize will be sent out automatically! you don't need to message
      anyone or post anywhere for it to happen. you'll get a DM once your ID is verified, and
      another DM when your prize is sent!
    </p>
    <p class="held-actions">
      {#if data.order.idvStatus === 'pending'}
        <a class="go" href="/api/auth/login?flow=shop">check my status</a>
      {:else}
        <a class="go" href={VERIFY_URL} target="_blank" rel="noopener">verify now</a>
        <a class="go" href="/api/auth/login?flow=shop">i verified, check again</a>
      {/if}
    </p>
  </div>
{/snippet}

<!-- the two prize grids, shared by the pick UI and the browse-only states.
     The selection classes (sel/dim, the pick counter) all key off state that's
     simply empty when there's nothing to pick, so the same markup serves both. -->
{#snippet prizeGrids()}
  <p class="suggest-note suggest-top">
    you can suggest prizes using
    <a class="keep" href="https://forms.hackclub.com/jame-gam-prize-suggestion" target="_blank" rel="noopener">this form</a>!
  </p>
  <!-- everyone but US addresses; signed out counts as abroad -->
  {#if abroad}
    <p class="suggest-note suggest-top">
      <button class="addr-edit customs-q" type="button" onclick={() => (modal = { kind: 'customs' })}>
        will i have to pay customs?
      </button>
    </p>
  {/if}
  <section class="group">
    <!-- "how it works"-style header: tag at the left, line trailing right -->
    <div class="gh">
      <span class="gh-tag"><h2 class="txt gh-title">the stuff</h2></span>
      <span class="gh-line" aria-hidden="true"></span>
    </div>
    <p class="gh-sub"><span class="gh-sub-t">pick any one</span></p>
    <ul class="grid feat">
      {#each FEATURED_ITEMS as p (p.src)}
        <li class:big={WIDE_FIG.has(p.src)}>
          <button
            class="tile"
            class:sel={currentPrizeSrc === p.src}
            class:dim={!browseOnly && blocked(p)}
            type="button"
            style="--h9:url('/assets/hover9_{hoverVar[p.src] ?? 'a'}@8x.png')"
            onclick={() => openModal(p)}
          >
            {#if p.fresh}<span class="fresh">new!</span>{/if}
            <span class="thumb">
              <img class="sd" src="/assets/prize_{imgOf(p)}.png" alt={p.alt} loading="lazy" />
              {#if WIDE_FIG.has(p.src)}<img class="md" src="/assets/prizemd_{imgOf(p)}.png" alt="" loading="lazy" {...sizeOf(`prizemd_${imgOf(p)}`)} />{/if}
            </span>
            <span class="name">{p.name}</span>
          </button>
        </li>
      {/each}
    </ul>
    <ul class="grid stuff">
      {#each stuff as p (p.src)}
        <li class:big={WIDE_FIG.has(p.src)}>
          <button
            class="tile"
            class:sel={currentPrizeSrc === p.src}
            class:dim={!browseOnly && blocked(p)}
            type="button"
            style="--h9:url('/assets/hover9_{hoverVar[p.src] ?? 'a'}@8x.png')"
            onclick={() => openModal(p)}
          >
            {#if p.fresh}<span class="fresh">new!</span>{/if}
            <span class="thumb">
              <img class="sd" src="/assets/prize_{imgOf(p)}.png" alt={p.alt} loading="lazy" />
              {#if WIDE_FIG.has(p.src)}<img class="md" src="/assets/prizemd_{imgOf(p)}.png" alt="" loading="lazy" {...sizeOf(`prizemd_${imgOf(p)}`)} />{/if}
            </span>
            <span class="name">{p.name}</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>

  <p class="or">or, instead of one thing:</p>

  <section class="group">
    <!-- "questions?"-style header: line filling left, tag at the right -->
    <div class="gh">
      <span class="gh-line" aria-hidden="true"></span>
      <span class="gh-tag"><h2 class="txt gh-title">indie games</h2></span>
    </div>
    <p class="gh-sub end">
      <span class="gh-sub-t">
        pick any {GAME_PICK_COUNT}{gamePicks.length ? ` (${gamePicks.length}/${GAME_PICK_COUNT})` : ''}
      </span>
    </p>
    <ul class="grid">
      {#each PRIZE_GAMES as p (p.src)}
        <li>
          <button
            class="tile"
            class:sel={gamePicks.includes(p.src)}
            class:dim={gamePicks.length >= GAME_PICK_COUNT && !gamePicks.includes(p.src)}
            type="button"
            style="--h9:url('/assets/hover9_{hoverVar[p.src] ?? 'a'}@8x.png')"
            onclick={() => openModal(p)}
          >
            {#if p.fresh}<span class="fresh">new!</span>{/if}
            <span class="thumb"><img src="/assets/prize_{imgOf(p)}.png" alt={p.alt} loading="lazy" /></span>
            <span class="name">{p.name}</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>

  <!-- the winners bracket: a third "instead of" branch, only orderable by the
       jam's top 10, and only shown to them. -->
  {#if data.winner}
  <section class="group bracket">
    <!-- "how it works"-style header: tag at the left, line trailing right -->
    <div class="gh">
      <span class="gh-tag crowned">
        <span class="crown" aria-hidden="true"></span>
        <h2 class="txt gh-title">winners bracket</h2>
      </span>
      <span class="gh-line" aria-hidden="true"></span>
    </div>
    <p class="gh-sub">
      <span class="gh-sub-t">
        you placed top 10! pick any one
      </span>
    </p>
    <ul class="grid">
      {#each PRIZE_BRACKET as p (p.src)}
        <li>
          <button
            class="tile"
            class:sel={currentPrizeSrc === p.src}
            class:dim={!browseOnly && blocked(p)}
            type="button"
            style="--h9:url('/assets/hover9_{hoverVar[p.src] ?? 'a'}@8x.png')"
            onclick={() => openModal(p)}
          >
            <span class="framed" style={frameVars(p.frame)}>
              <!-- the 2x sprite in the frame's opening: it's a much bigger
                   spot than a plain tile, and the hd twin fills it at a clean
                   integer scale instead of blurring the 1x up -->
              <span class="thumb"><img src={hdSrc(p)} alt={p.alt} loading="lazy" /></span>
            </span>
            <span class="name">{p.name}</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>
  {/if}

  <p class="suggest-note">
    don't see anything you like?
    <a class="keep" href="https://forms.hackclub.com/jame-gam-prize-suggestion" target="_blank" rel="noopener">suggest a prize!</a>
  </p>
{/snippet}

<!-- order errors, shared by the modal's three spots. the API's "fix it on
     auth.hackclub.com" errors end in "sign in again" - linkify that phrase to
     the shop sign-in, which re-pulls their HCA data into a fresh session (the
     usual fix: they added the phone/address after signing in here) -->
{#snippet errline()}
  {#if errorMsg}
    <p class="err">
      {#each errorMsg.split('sign in again') as part, i (i)}
        {#if i}<a href="/api/auth/login?flow=shop">sign in again</a>{/if}{part}
      {/each}
    </p>
  {/if}
{/snippet}

{#if teenPopup}
  <TeenSignupPopup ref={teenRef} onclose={closeTeen} />
{/if}

<!-- ===== the item modal (info + order/add) ===== -->
{#if modal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="overlay" onclick={closeModal}>
    <div
      class="modal"
      class:duo={modal.kind === 'item' || modal.kind === 'game'}
      class:wide-fig={modal.kind === 'item' && WIDE_FIG.has(modal.p?.src)}
      class:addr={modal.kind === 'address'}
      class:customs-pop={modal.kind === 'customs'}
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      bind:this={modalEl}
      onclick={(e) => e.stopPropagation()}
    >
      <button class="modal-x" type="button" aria-label="close" onclick={closeModal}>x</button>

      {#if modal.kind === 'address'}
        <!-- shipping question, asked once up front (mimics the fillout signin
             card: identity header row, the address rows as the main block,
             then a footer with the fix-it note left and the action right) -->
        <div class="m-body addr-body">
          <div class="addr-head">
            <p class="m-name">shipping</p>
            <p class="addr-who">
              signed in as {data.me.email} -
              <a class="keep" href="/api/auth/logout">not you?</a>
            </p>
          </div>
          <div class="addr-list" role="radiogroup" aria-label="shipping address">
            {#each data.addresses as a (a.id)}
              <button
                class="addr-row"
                class:on={String(a.id) === String(addressId) && !noStickers}
                type="button"
                role="radio"
                aria-checked={String(a.id) === String(addressId) && !noStickers}
                onclick={() => {
                  addressId = a.id;
                  noStickers = false;
                }}
              >
                <span class="mark" aria-hidden="true"></span>
                <span
                  >{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}{a.region ? `, ${a.region}` : ''}, {a.country}{#if !a.phone}
                    <span class="no-phone">(needs a phone number!)</span>{/if}</span
                >
              </button>
            {/each}
            <button
              class="addr-row"
              class:on={noStickers}
              type="button"
              role="radio"
              aria-checked={noStickers}
              onclick={() => (noStickers = !noStickers)}
            >
              <span class="mark" aria-hidden="true"></span>
              <span
                >don't ship me any stickers!{#if data.addresses.some((a) => isAbroad(a.country))}
                  <!-- hidden, not removed, for a US address: the popup keeps its size -->
                  <span class="from-us" class:off={!isAbroad(pickedCountry)}>(stickers ship from the US!)</span>{/if}</span
              >
            </button>
          </div>
          {#if orderedItem && data.addresses.some((a) => needsCustomsOk(orderedItem, a.country))}
            <p class="m-note ships-note" class:off={!needsCustomsOk(orderedItem, pickedCountry)}>
              your prize will ship from {orderedItem.shipsFrom}; hack club can't cover customs
            </p>
          {/if}
          {@render errline()}
          <div class="addr-foot">
            <p class="m-note">
              wrong address? edit it on
              <a href="https://auth.hackclub.com/addresses" target="_blank" rel="noopener">auth.hackclub.com</a>
            </p>
            <button
              class="cta"
              type="button"
              disabled={submitting}
              onclick={confirmAddress}
            >
              {@render busyLabel(data.order ? 'update my order!' : 'sounds good!', 'saving...')}
            </button>
          </div>
        </div>
      {:else if modal.kind === 'customs'}
        <!-- copy is Augie's, verbatim -->
        <div class="m-body customs-info">
          <p class="m-name">will i have to pay customs?</p>
          <p>
            it depends on the prize, but probably not! hack club can't cover customs, so we try to
            ship from within your country.
          </p>
          <ul>
            <li><b>digital prizes (games, software, etc):</b> no customs</li>
            <li>
              <b>blahaj, thumby, hack club magazine, or any shirt:</b> probably, if you're outside
              the US, because these will usually ship from within the US
            </li>
            <li>
              <b>everything else:</b> probably not! if we can't ship from within your country, we'll
              check with you first.
            </li>
          </ul>
          <p>
            stickers will also ship from the US, so they may be subject to customs. you can choose
            not to get them if you'd prefer!
          </p>
        </div>
      {:else if modal.kind === 'games-confirm'}
        <!-- confirm step: one centered column -->
        <div class="m-body center">
          <p class="m-name">your {GAME_PICK_COUNT} games</p>
          <div class="m-games">
            {#each gamePicks as src (src)}
              <img
                src="/assets/prize_{imgOf(src)}.png"
                alt={PRIZE_GAMES.find((g) => g.src === src)?.name}
                style={figStyle(`/assets/prize_${imgOf(src)}.png`)}
              />
            {/each}
          </div>
          <p class="m-info">{pickNames.join(', ')}</p>
          {@render errline()}
          <div class="m-actions">
            <button class="cta" type="button" disabled={submitting} onclick={orderGames}>
              {@render busyLabel(`order these ${GAME_PICK_COUNT}!`, 'ordering...')}
            </button>
            <button class="go quiet" type="button" disabled={submitting} onclick={closeModal}>
              let me keep thinking
            </button>
          </div>
        </div>
      {:else}
        <!-- item step: big product shot on the left, info stack on the right -->
        <span class="m-fig"
          ><img src={hdSrc(modal.p.src)} alt={modal.p.alt} style={figStyle(hdSrc(modal.p.src))} /></span
        >
        <div class="m-body">
          <p class="m-name">{modal.p.name}</p>
          {#if modal.p.href}
            <!-- the icon lives inside the nowrap domain span, so wherever the
                 line wraps it stays glued to the right of the last letter -->
            <a class="m-link" href={modal.p.href} target="_blank" rel="noopener">
              <span class="m-link-pre">check it out on</span>
              <span class="m-link-dom"
                >{domainOf(modal.p.href)}<img
                  class="m-ext"
                  src="/assets/extlink.png"
                  alt="(opens in a new tab)"
                /></span
              >
            </a>
          {/if}
          {#if modal.p.blurb}
            <p class="m-info">{@html modal.p.blurb}</p>
          {/if}
          {#if modal.kind === 'item' && modal.p.blockCountries?.length && (browseOnly || blocked(modal.p))}
            <!-- signed in, name only their country; signed out, the list is a click away -->
            {#if !browseOnly}
              <p class="m-unavailable">
                not available in {countryIn(shipCountry, modal.p.blockCountries)} :(
              </p>
            {:else if modal.p.blockCountries.length === 1}
              <p class="m-unavailable">not available in {modal.p.blockCountries[0]}</p>
            {:else}
              <p class="m-unavailable">
                not available in <button
                  type="button"
                  class="m-countries"
                  aria-expanded={showCountries}
                  onclick={() => (showCountries = !showCountries)}>some countries</button
                >{#if showCountries}<span class="m-country-list">{modal.p.blockCountries.join(', ')}</span>{/if}
              </p>
            {/if}
          {/if}
          {#if modal.kind === 'game'}
            <p class="m-note">instead of one prize, you can grab {GAME_PICK_COUNT} indie games.</p>
          {/if}
          {#if modal.p.bracket && bracketLocked}
            <p class="m-note">
              the winners bracket is for the jam's top 10! not pickable for you,
              but have a look.
            </p>
          {/if}

          {#if modal.kind === 'item' && modal.p.opts && !browseOnly && !(modal.p.bracket && bracketLocked)}
            <!-- one button row per option group (size, colour, ...). The label
                 only earns its line when there's more than one group to tell
                 apart. -->
            {#each modal.p.opts as g (g.key)}
              {#if modal.p.opts.length > 1}
                <p class="opt-label">{g.label}</p>
              {/if}
              <div class="sizes">
                {#each g.choices as choice, i (choice)}
                  <button
                    class="size"
                    class:sel={picksFor(modal.p)[g.key] === choice}
                    type="button"
                    aria-pressed={picksFor(modal.p)[g.key] === choice}
                    style="--h9:url('/assets/hover9_{'abc'[i % 3]}@8x.png')"
                    onclick={() => setOption(modal.p, g, choice)}>{choice}</button
                  >
                {/each}
              </div>
              {#if g.note}
                <p class="m-note">{g.note}</p>
              {/if}
            {/each}
          {/if}

          {@render errline()}

          {#if browseOnly}
            <!-- browse-only: no order action; the header's note/sign-in covers it -->
          {:else if modal.p.bracket && bracketLocked}
            <!-- locked bracket item: the "top 10 only" note above is the whole
                 explanation, so no action here -->
          {:else if modal.kind === 'item' && blocked(modal.p)}
            <!-- blocked in this country: no order action at all; the "not
                 available in ..." line under the blurb is the only explanation -->
          {:else if modal.kind === 'game'}
            {#if gamePicks.includes(modal.p.src)}
              <!-- with all 3 picked, this modal is also the way back to ordering
                   (the section header has no order button) -->
              <div class="m-actions">
                {#if gamePicks.length === GAME_PICK_COUNT && gamesDirty}
                  <button class="cta" type="button" onclick={() => (modal = { kind: 'games-confirm' })}>
                    order these {GAME_PICK_COUNT}!
                  </button>
                {/if}
                <button class="go quiet" type="button" onclick={() => removeGame(modal.p)}>
                  remove from my picks
                </button>
              </div>
            {:else if gamePicks.length < GAME_PICK_COUNT}
              <button class="cta" type="button" onclick={() => addGame(modal.p)}>
                add to my picks ({gamePicks.length + 1}/{GAME_PICK_COUNT})
              </button>
            {:else}
              <p class="fine">you've already picked {GAME_PICK_COUNT}, remove one first</p>
            {/if}
          {:else if currentPrizeSrc === modal.p.src && optionsMatchOrder(modal.p)}
            <p class="fine">this is your current pick!</p>
          {:else}
            {#if needsCustoms(modal.p)}{@render customsBox(modal.p)}{/if}
            <button
              class="cta"
              type="button"
              disabled={submitting ||
                !optionsReady(modal.p) ||
                (needsCustoms(modal.p) && !customsOk(modal.p))}
              onclick={() => orderPrize(modal.p)}
            >
              {@render busyLabel(
                currentPrizeSrc === modal.p.src
                  ? `update the ${modal.p.opts.map((g) => g.label).join(' + ')}!`
                  : data.order
                    ? 'switch my pick to this!'
                    : 'get this one!',
                'ordering...'
              )}
            </button>
          {/if}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  /* the boot vignette in app.html is for the homepage's logo boot; nothing
     fades it out on subpages, so hide it here */
  :global(#boot-vignette) {
    display: none;
  }

  /* two font sizes total: --t-title (page title) and --t-card (everything
     else) - no fine print smaller than the body */
  /* ===== edge doodles ===== */
  /* spans the full page height, breaks out of the centre column to the
     viewport edges; body's overflow-x:clip contains the poking doodles */
  .shop-doodles {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: 100vw;
    transform: translateX(-50%);
    z-index: -1; /* behind the page content (.page makes the stacking context) */
    pointer-events: none;
    /* clip here, not just on body: phones widen the whole layout (and every
       fixed popup with it) to fit anything poking past the right edge */
    overflow-x: clip;
  }
  .ed {
    position: absolute;
    top: var(--top);
    width: calc(var(--w) * var(--scale));
    opacity: 0.05;
  }

  /* dust layer: same full-bleed breakout as .shop-doodles, behind the content */
  .shop-dust {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: 100vw;
    transform: translateX(-50%);
    z-index: -1;
    pointer-events: none;
  }
  .ed.left {
    left: calc(var(--edge) * var(--scale));
  }
  .ed.right {
    right: calc(var(--edge) * var(--scale));
  }
  .ed img {
    display: block;
    width: 100%;
    height: auto;
  }
  /* once the gutters get tight enough that a doodle would sit under the column,
     drop to EdgeDoodles' "crowded" faintness */
  @media (max-width: 1359px) {
    .ed {
      opacity: 0.022;
    }
  }

  .page {
    max-width: calc(900px * var(--scale));
    margin: 0 auto;
    position: relative;
    z-index: 1; /* above the fixed doodle layer */
    padding: calc(48px * var(--scale)) var(--col-pad) calc(64px * var(--scale));
    box-sizing: border-box;
    color: var(--ink);
    font-size: var(--t-card);
    /* flex column so the slim (panel-only) states can centre vertically: the
       panel's auto block margins split the leftover viewport space, and the
       deadline note lands at the bottom */
    display: flex;
    flex-direction: column;
    min-height: 100svh;
  }
  .page.slim {
    padding-bottom: calc(40px * var(--scale));
  }
  .page.slim .panel {
    margin-block: auto;
  }
  /* the locked-order card centres like the slim panels do */
  .page.slim .picked {
    margin-block: auto;
  }

  .head {
    text-align: center;
    margin-bottom: calc(28px * var(--scale));
  }
  /* fresh pick (nothing ordered yet): the title starts ~1/8 down the first
     screen and everything scrolls up from under it */
  .head.sunk {
    margin-top: calc(12.5svh - 48px * var(--scale));
  }
  .title {
    font-size: var(--t-title);
    font-weight: normal;
  }
  .title.big {
    font-size: calc(64px * var(--scale));
    min-height: 1.14em; /* the height it has once the wiggle starts */
  }
  /* triple selector: has to out-rank .lede (max-width) and .lede.center
     (margin), which both come later in this sheet */
  .lede.center.intro2 {
    margin: calc(64px * var(--scale)) auto 0; /* well clear of the big title */
    max-width: calc(var(--col) * 0.75); /* 3/4 of the landing centre column */
    line-height: 1.05;
  }
  .cd-time {
    color: var(--ink);
  }
  /* stays on one line */
  .keep {
    white-space: nowrap;
  }
  /* takes up its space, shows nothing */
  .off {
    visibility: hidden;
  }
  .cd,
  .swap {
    display: inline-grid;
  }
  .cd > *,
  .swap > * {
    grid-area: 1 / 1;
  }
  /* where things ship, small and quiet under the intro; reopens the modal */
  /* faded via color (not opacity) so the accent links inside stay full red */
  .ship-note {
    margin: calc(18px * var(--scale)) 0 0;
    color: rgba(80, 75, 73, 0.55);
  }

  .panel {
    max-width: calc(560px * var(--scale));
    margin: 0 auto;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(18px * var(--scale));
  }
  .lede {
    margin: 0;
    line-height: 1.35;
    max-width: 65ch;
  }
  .lede.center {
    text-align: center;
    margin: 0 auto;
    display: block;
  }
  .steps {
    margin: 0;
    padding-left: 1.4em;
    text-align: left;
    line-height: 1.5;
  }

  /* the noaddress state: the one slim state with real steps to follow, so it
     breaks the centered-column mold - left-aligned, wider, steps spaced out */
  .panel.addr-need {
    max-width: calc(620px * var(--scale));
    align-items: flex-start;
    text-align: left;
  }
  .panel.addr-need .steps {
    display: flex;
    flex-direction: column;
    gap: calc(12px * var(--scale));
    line-height: 1.35;
  }

  /* actions are plain links (or link-shaped buttons) */
  .go {
    font-family: inherit;
    font-size: var(--t-card);
    color: var(--accent);
    background: none;
    border: none;
    padding: 0;
    text-decoration: underline;
  }
  .go:disabled {
    opacity: 0.4;
  }

  /* the shipping address IS the edit control: a red link with augie's pencil
     doodle hanging off the end (opens the address modal) */
  .addr-edit {
    font-family: inherit;
    font-size: inherit;
    color: var(--accent);
    background: none;
    border: none;
    padding: 0;
    text-align: inherit;
    text-decoration: underline;
  }
  .pencil {
    height: calc(19px * var(--scale));
    width: auto;
    aspect-ratio: 19 / 21;
    image-rendering: pixelated;
    display: inline-block;
    vertical-align: baseline;
    margin-left: calc(7px * var(--scale));
  }

  /* "change my pick" - sits well clear of the rainbow card, dropdown chevron
     hinting at the grids it reveals */
  .picked-change {
    margin-top: calc(38px * var(--scale));
    color: var(--ink);
    text-decoration-color: rgba(80, 75, 73, 0.3);
  }
  .chevron {
    height: calc(10px * var(--scale));
    width: auto;
    aspect-ratio: 23 / 13;
    image-rendering: pixelated;
    display: inline-block;
    vertical-align: calc(1px * var(--scale));
    margin-left: calc(8px * var(--scale));
  }

  /* the order deadline, pinned to the bottom of the slim states */
  .deadline {
    margin: calc(48px * var(--scale)) auto 0;
    max-width: var(--col); /* match the landing centre column */
    text-align: center;
    line-height: 1.15;
    color: rgba(80, 75, 73, 0.85);
  }
  .deadline .jam-name {
    color: #af5550; /* the red from juniper_text.png ("the" / "game jam") */
  }
  /* the signed-out header version: tucked under the intro, fainter (element
     opacity so the red jam name fades with the rest) */

  /* "signed in as ..." - pinned to the very bottom, same size as everything else */
  .who-bottom {
    margin: calc(56px * var(--scale)) auto 0;
    text-align: center;
    color: rgba(80, 75, 73, 0.85);
  }
  /* short shop pages (grids collapsed): the free space goes above this line so
     it always hugs the page bottom. Slim states keep their own auto-margin
     centering, so only the full shop view gets the pin. */
  .page:not(.slim) .who-bottom {
    margin-top: auto;
    padding-top: calc(56px * var(--scale));
  }

  .fine {
    margin: 0;
    color: rgba(80, 75, 73, 0.55);
  }
  /* the suggestion-form nudge under the games grid, for anyone who scrolled
     the whole pool without clicking */
  .suggest-note {
    margin: calc(44px * var(--scale)) 0 0;
    text-align: center;
    color: rgba(80, 75, 73, 0.55);
  }
  /* the top copy, between the header and "the stuff" (the .group below brings
     its own 36px, so keep this one tighter) */
  .suggest-note.suggest-top {
    margin-top: calc(8px * var(--scale));
  }
  .err {
    margin: 0;
    color: var(--accent);
  }

  /* the IDV hold banner, under the your-pick card: the two paragraphs, then the
     two actions side by side (they wrap on a phone) */
  .held {
    max-width: calc(620px * var(--scale));
    margin-top: calc(26px * var(--scale));
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(14px * var(--scale));
    text-align: center;
  }
  .held a {
    color: var(--accent);
  }
  .held-actions {
    margin: calc(4px * var(--scale)) 0 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: calc(10px * var(--scale)) calc(32px * var(--scale));
  }

  /* ===== "your pick" card (existing order, still changeable) =====
     the landing prizes box treatment: sketchy rainbow border drawn live by
     use:rainbowBorder (notch:false - no title indent), prize art on the left,
     the details stacked on the right. */
  .picked {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(10px * var(--scale));
    margin-top: calc(44px * var(--scale)); /* clear of the intro above */
    margin-bottom: calc(4px * var(--scale)); /* .group's own top margin follows */
  }
  .picked-card {
    position: relative;
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: calc(40px * var(--scale));
    padding: calc(38px * var(--scale)) calc(46px * var(--scale));
  }
  /* picked games: the covers make a row up top, the details sit centered below */
  .picked-card.stack {
    flex-direction: column;
    gap: calc(24px * var(--scale));
  }
  .picked-card.stack .picked-info {
    align-items: center;
    text-align: center;
  }
  /* border layer: fills the card (+8px bleed so nudged edges aren't cropped) */
  .picked-border {
    position: absolute;
    inset: -8px;
    pointer-events: none;
    z-index: 0;
  }
  .picked-fig {
    position: relative;
    z-index: 1;
    flex: none;
    display: flex;
    align-items: center;
    gap: calc(24px * var(--scale));
  }
  /* each prize sits in a square, tilted a stable hair (--rot from its name) */
  .pk-sq {
    width: calc(210px * var(--scale));
    height: calc(210px * var(--scale));
    display: flex;
    align-items: center;
    justify-content: center;
    transform: rotate(var(--rot, 0deg));
  }
  .picked-fig.multi .pk-sq {
    width: calc(132px * var(--scale));
    height: calc(132px * var(--scale));
  }
  /* fill the square (the art is tiny natively, so max-* would never upscale) */
  .pk-sq img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .picked-info {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: calc(6px * var(--scale));
    text-align: left;
    min-width: 0;
  }
  .picked-label {
    margin: 0;
    opacity: 0.55;
  }
  .picked-name {
    margin: 0;
    font-size: var(--t-title);
    font-family: 'augiepixel', sans-serif;
    line-height: 1.1;
  }
  @media (max-width: 679px) {
    .picked-card {
      flex-direction: column;
      gap: calc(18px * var(--scale));
    }
    .picked-info,
    .picked-card.stack .picked-info {
      width: 100%;
      align-items: flex-start;
      text-align: left;
    }
  }

  /* the sketchy rainbow border fill (copied from Prizes.svelte, where it's
     component-scoped): a tiling rainbow texture clipped by the mask that
     use:rainbowBorder builds at runtime */
  .rainbow-box {
    pointer-events: none;
    background-image: url('/assets/rainbow_texture.png');
    background-repeat: repeat;
    background-size: calc(465px * var(--scale)) calc(302px * var(--scale));
    background-position: 0 0;
    image-rendering: pixelated;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-size: 100% 100%;
    mask-size: 100% 100%;
    -webkit-mask-position: 0 0;
    mask-position: 0 0;
  }

  /* the prize box: the your-pick card's frame and spacing, in the outline
     gray of the site's sketch boxes (email_box542 / prize_line #d9d4d8) */
  /* sized to what it holds (up to the column), padded evenly: the vertical
     and horizontal insets are one step apart on the page's scale */
  .pbox {
    position: relative;
    box-sizing: border-box;
    width: fit-content;
    max-width: 100%;
    margin: 0 auto;
    padding: calc(32px * var(--scale)) calc(40px * var(--scale));
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(12px * var(--scale));
    text-align: center;
  }
  /* the header ends with its own 28px; these top it up to the same 40px the
     box keeps below it, so the box sits evenly between the stickers line and
     the suggest line (and the your-pick card the same under the header) */
  .head + .pbox,
  .head + .picked {
    margin-top: calc(12px * var(--scale));
  }
  .pbox + .suggest-note.suggest-top {
    margin-top: calc(40px * var(--scale));
  }
  .pbox > :not(.pbox-frame),
  .panel.boxed > :not(.pbox-frame) {
    position: relative; /* over the frame layer */
  }
  .pbox-frame {
    position: absolute;
    inset: -8px;
    pointer-events: none;
  }
  .rainbow-box.gray {
    background-image: none;
    background-color: #d9d4d8;
  }
  .pbox.left {
    align-items: flex-start;
    text-align: left;
  }
  .pbox-note {
    margin: 0;
    max-width: calc(560px * var(--scale)); /* the slim panels' measure */
    line-height: 1.15;
  }
  .pbox-note.countdown {
    color: rgba(80, 75, 73, 0.55);
  }
  .pbox .ship-note {
    margin: 0;
  }
  /* the panel-only states (not eligible, rejected, no address, error,
     cancelled) sit in the same gray box */
  .panel.boxed {
    position: relative;
    box-sizing: border-box;
    max-width: calc(640px * var(--scale)); /* 560 of text + the insets */
    padding: calc(32px * var(--scale)) calc(40px * var(--scale));
  }
  @media (max-width: 639px) {
    .pbox,
    .panel.boxed {
      padding: calc(24px * var(--scale));
    }
  }

  /* ===== groups + tile grid ===== */
  .group {
    margin-top: calc(36px * var(--scale));
  }
  /* section headers, straight from the landing vocabulary: a q_box sketch tag
     holding the title + the hand-drawn underline550 line filling the rest of
     the row (cropped, not stretched), with the pick-note at the far end.
     "the stuff" puts the tag left (how-it-works style); "indie games" puts it
     right (questions? style) - the markup order decides, the CSS is shared. */
  .gh {
    display: flex;
    align-items: center;
    gap: calc(14px * var(--scale));
    width: 100%;
    margin-bottom: calc(18px * var(--scale));
  }
  .gh-tag {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    /* taller than the landing q-tag: "indie games" has a descender (g) that
       needs room under the baseline */
    padding: calc(8px * var(--scale)) calc(24px * var(--scale)) calc(10px * var(--scale));
    background: url('/assets/q_box.png') center / 100% 100% no-repeat;
    image-rendering: pixelated;
  }
  .gh-title {
    margin: 0;
    font-weight: normal;
    font-size: var(--t-title);
    line-height: 1;
    white-space: nowrap;
  }
  /* the wiggle tiles at its natural scale (never stretched to the row width,
     which upscaled it enough to crop the peaks top/bottom) */
  .gh-line {
    flex: 1 1 auto;
    height: calc(14px * var(--scale));
    min-width: calc(40px * var(--scale));
    background: url('/assets/underline550.png') left center repeat-x;
    background-size: auto 100%;
    image-rendering: pixelated;
  }
  .gh-line img {
    display: none; /* kept in the DOM for the landing-parity markup */
  }
  /* the pick-note, on its own line under the header's tag */
  .gh-sub {
    margin: calc(2px * var(--scale)) 0 calc(16px * var(--scale));
    display: flex;
    align-items: baseline;
    justify-content: flex-start;
    gap: calc(16px * var(--scale));
    flex-wrap: wrap;
  }
  .gh-sub.end {
    justify-content: flex-end;
  }
  .gh-sub-t {
    opacity: 0.5;
  }
  .go.quiet {
    color: var(--ink);
    opacity: 0.45;
    text-decoration: none;
  }
  .go.quiet:hover {
    text-decoration: underline;
  }
  .or {
    margin: calc(30px * var(--scale)) 0 0;
    text-align: center;
    opacity: 0.55;
  }

  .grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(calc(180px * var(--scale)), 1fr));
    gap: calc(12px * var(--scale));
    grid-auto-flow: dense; /* small tiles backfill the holes the 2x2s leave */
  }
  /* the featured shirts: double-wide tiles, so two of them sit side by side
     across the top of a 4-column grid. Height follows the art + name instead of
     a fixed row, so there's no dead space above or below the shirts. The art is
     the 156px medium sprite at exactly 2x (pixelated like everything else);
     the 1x sprite stays hidden until the narrow fallback below. */
  .grid li.big {
    grid-column: span 2;
  }
  .grid li.big .tile {
    height: auto;
  }
  .grid li.big .thumb {
    height: auto;
  }
  .grid li.big .sd {
    display: none;
  }
  .grid li.big .md {
    width: 312px;
    height: auto;
  }
  /* the double-wides only pair up across a 4-column grid (4 x 180px + 3 x 12px
     gaps, x0.9 --scale = 680px). Narrower, they're ordinary tiles with the 1x
     sprite that still lead the grid, rather than each eating a whole row. */
  .stuff {
    container-type: inline-size;
  }
  @container (max-width: 679px) {
    .grid li.big {
      grid-column: auto;
    }
    .grid li.big .tile {
      height: calc(240px * var(--scale));
    }
    .grid li.big .thumb {
      height: calc(108px * var(--scale));
    }
    .grid li.big .sd {
      display: block;
    }
    .grid li.big .md {
      display: none;
    }
  }

  /* the three featured shirts get their own row above the stuff grid. Where it
     fits, the row is wider than the centre column (each tile keeps the 312px
     medium sprite at 2x); narrower, the tiles shrink with it, and under ~680px
     the shared container query below swaps in the 1x sprite, still 3 across. */
  .grid.feat {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-auto-flow: row;
    width: min(calc(1140px * var(--scale)), calc(100vw - 32px));
    margin: 0 0 calc(12px * var(--scale)) 50%;
    transform: translateX(-50%);
    container-type: inline-size;
  }
  .grid.feat li.big {
    grid-column: auto;
  }
  .grid.feat li.big .md {
    width: 100%;
    max-width: 312px;
  }

  /* every card the same size, no borders; hover paints the lumpy 9-slice bg
     (one of 3 skins via --h9, rolled per item per page load) */
  .tile {
    position: relative;
    z-index: 0;
    width: 100%;
    height: calc(240px * var(--scale)); /* room for 3-line names */
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(8px * var(--scale));
    font-family: inherit;
    font-size: var(--t-card);
    color: var(--ink);
    text-align: center;
    background: transparent;
    border: none;
    border-radius: calc(10px * var(--scale));
    padding: calc(20px * var(--scale)) calc(12px * var(--scale));
    cursor: pointer;
  }
  /* the hover bg lives on an inset pseudo so two adjacent hovers never touch -
     there's always a gap between two gray patches (inset + grid gap) */
  .tile::before {
    content: '';
    position: absolute;
    inset: calc(4px * var(--scale));
    z-index: -1;
    pointer-events: none;
    border: calc(20px * var(--scale)) solid transparent;
    /* stretch (not tile) the side cells - the lumps just get gently pulled.
       The @8x asset is the 30x30 source pre-scaled nearest-neighbour (slice 80
       = 10 art px), because browsers ignore image-rendering on border-image
       and would bilinear-blur the 1x art. Edit the 30x30 source in aseprite,
       then: magick hover9_X.png -scale 800% hover9_X@8x.png */
    border-image: var(--h9, url('/assets/hover9_a@8x.png')) 80 fill stretch;
    image-rendering: pixelated;
    opacity: 0;
  }
  .tile:hover::before,
  .tile:focus-visible::before {
    opacity: 1;
  }
  /* selection = the lumpy bg stays on; hovering a selected tile darkens it */
  .tile.sel::before {
    opacity: 1;
  }
  .tile.sel:hover::before,
  .tile.sel:focus-visible::before {
    filter: brightness(0.93);
  }
  .tile.dim {
    opacity: 0.4;
  }
  /* ===== the winners bracket ===== */
  /* the top shelf: a crown perched on the header tag and a gilt frame around
     every item, so the tier reads as a step up from the other two grids. Its
     header and pick-note stay at full strength even while the tiles are
     locked - it's a real thing you could have won, not dead chrome. */
  /* extra air above the header: the crown hangs off the top of the tag and
     needs somewhere to hang */
  .group.bracket {
    margin-top: calc(84px * var(--scale));
  }
  /* the trailing rule picks up the crown's yellow instead of the grey the other
     two sections use. Same art, recoloured pixel-for-pixel (identical alpha) -
     see underline550_crown.png. */
  .bracket .gh-line {
    position: relative;
    background-image: url('/assets/underline550_crown.png');
  }

  /* ---- the gold shimmer on the crown + its rule ----
     A highlight sweeps across both, slowly and on the same clock so they read
     as one piece of gilding catching the light. The moving gradient is masked
     by the artwork itself, so it lights up exactly the painted pixels and
     nothing around them - the flat #dbd991 underneath is what shows when the
     highlight is elsewhere (and is the whole thing if masks aren't supported).
     The gradient holds two identical periods across a 200%-wide box, so
     shifting it by exactly one period loops with no visible seam - and each
     period is one long soft swell rather than a glint, so the light spreads
     over most of the artwork at once. */
  .crown::after,
  .bracket .gh-line::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background-image: linear-gradient(
      100deg,
      transparent 0%,
      rgba(250, 245, 178, 0.7) 25%,
      transparent 50%,
      rgba(250, 245, 178, 0.7) 75%,
      transparent 100%
    );
    background-size: 200% 100%;
    background-repeat: repeat-x;
    animation: gild 11s linear infinite;
  }
  .crown::after {
    -webkit-mask: url('/assets/crown.png') center / 100% 100% no-repeat;
    mask: url('/assets/crown.png') center / 100% 100% no-repeat;
  }
  /* the rule tiles, so its mask has to tile on the same grid as its background */
  .bracket .gh-line::after {
    -webkit-mask: url('/assets/underline550_crown.png') left center / auto 100% repeat-x;
    mask: url('/assets/underline550_crown.png') left center / auto 100% repeat-x;
  }
  @keyframes gild {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: 0% 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .crown::after,
    .bracket .gh-line::after {
      animation: none;
      opacity: 0;
    }
  }
  /* the framed grid is dense, so the header, the pick-note and the wall each
     need more room to breathe than the other two sections' do */
  .bracket .gh {
    margin-bottom: calc(34px * var(--scale));
  }
  .bracket .gh-sub {
    margin: calc(14px * var(--scale)) 0 calc(54px * var(--scale));
  }
  /* the crown straddles the tag's top-left corner, sitting on it rather than
     inside it. Same --scale pixel grid as q_box, so it reads as one drawing. */
  .gh-tag.crowned {
    position: relative;
    overflow: visible;
  }
  .crown {
    position: absolute;
    /* the crown art is 39x29 at 1x, drawn at the same pixel scale as the q_box
       border it perches on: q_box is 197x46 native and renders about 1.45x
       that (per --scale), so the crown's pixels match the box's pixels */
    width: calc(39px * 1.45 * var(--scale));
    aspect-ratio: 39 / 29;
    background: url('/assets/crown.png') center / 100% 100% no-repeat;
    /* it straddles the corner: the band's left leg hangs over the box's left
       edge and its base overlaps the top edge, so it sits ON the corner rather
       than floating above it */
    top: calc(-28px * var(--scale));
    left: calc(-14px * var(--scale));
    image-rendering: pixelated;
    pointer-events: none;
  }
  /* not a grid: the frames are all different shapes, so they hang in masonry
     columns like a salon wall rather than in ruled rows with ragged gaps under
     the shorter ones. column-width (not column-count) keeps it responsive -
     three columns at full width, then two, then one, with no breakpoints. */
  .bracket .grid {
    display: block;
    columns: calc(250px * var(--scale));
    column-gap: calc(30px * var(--scale));
  }
  .bracket .grid li {
    break-inside: avoid;
    margin-bottom: calc(34px * var(--scale));
  }
  /* framed tiles: the tile is the frame, its aspect locked to the art's own
     1719:1600 so the gilt is never stretched, and the product shot sits in the
     opening (measured off the source: 14.7/15.0% side, 17.9/18.2% top/bottom). */
  .bracket .tile {
    height: auto;
    padding: calc(10px * var(--scale)) 0 0;
    gap: calc(10px * var(--scale));
    /* frames differ in height; hang them all from a common top edge */
    justify-content: flex-start;
  }
  /* the lumpy hover patch is inset from the tile everywhere else; here the
     frame is the thing being hovered, so the patch has to reach around it
     rather than tuck inside its edges */
  .bracket .tile::before {
    inset: calc(-6px * var(--scale));
  }
  /* each item hangs in its own frame (frames.js supplies the vars), all sized
     to the same area so a tall portrait and a wide landscape read as equally
     big pictures - a gallery wall of mismatched frames, not mismatched sizes. */
  .framed {
    position: relative;
    /* --fr-h is sqrt(1/aspect), so this is sqrt(area): every frame covers the
       same area whatever its shape */
    height: calc(var(--fr-h) * 193px * var(--scale));
    aspect-ratio: var(--fr-ar);
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  /* The frame art, at full strength. It doesn't shout over the page because the
     art itself is desaturated into the site's palette band (S~33 / L~71, where
     the site's chrome and accents live) by build-frames.sh, rather than being
     faded with opacity. Undistorted (not a 9-slice), so crests, oval openings
     and ornamental corners all survive intact.
     The source is deliberately low-res (150px on the long side), so it scales
     up nearest-neighbour onto a chunky pixel grid like the rest of the art
     instead of reading as a photograph. */
  .framed::before {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--fr) center / 100% 100% no-repeat;
    image-rendering: pixelated;
    pointer-events: none;
  }
  /* the opening is placed with `inset`, NOT percentage padding: padding
     percentages resolve against the container's WIDTH on all four sides, which
     silently squashes the opening on every frame that isn't square. */
  .bracket .thumb {
    position: absolute;
    inset: var(--fr-pt) var(--fr-pr) var(--fr-pb) var(--fr-pl);
    height: auto;
    width: auto;
  }
  /* a mat: the picture never runs right up to the moulding */
  .bracket .thumb img {
    max-width: 84%;
    max-height: 84%;
  }
  .bracket .name {
    flex: none;
    justify-content: center;
    padding-bottom: calc(14px * var(--scale));
  }
  /* the little "new!" sticker on freshly-added prizes */
  .fresh {
    position: absolute;
    top: calc(8px * var(--scale));
    right: calc(8px * var(--scale));
    transform: rotate(9deg);
    color: #dbd991;
    font-size: calc(var(--t-card) * 0.85);
    pointer-events: none;
  }
  .thumb {
    flex: none;
    height: calc(108px * var(--scale));
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .thumb img {
    max-height: 100%;
    max-width: 100%; /* right up to the card's padding, just not the text */
  }
  .name {
    flex: 1;
    display: flex;
    align-items: center;
    line-height: 1.05;
  }

  /* option rows (size, colour, ...). Colour names are words, so the row wraps
     rather than running off the panel on the 5-colour hoodie. */
  .sizes {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: calc(8px * var(--scale));
  }
  /* "color" over its button row - only rendered when an item has more than one
     group, so the m-body gap is pulled back in to keep the pair together */
  .opt-label {
    margin: 0 0 calc(-16px * var(--scale));
    line-height: 1.3;
    opacity: 0.75;
  }
  /* square-ish option buttons with the same lumpy hover/selected skins as the
     cards; single letters stay square, words just widen the box */
  .size {
    position: relative;
    z-index: 0;
    min-width: calc(56px * var(--scale));
    height: calc(56px * var(--scale));
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: inherit;
    font-size: var(--t-card);
    color: var(--ink);
    background: none;
    border: none;
    padding: 0 calc(14px * var(--scale));
    opacity: 0.6;
    cursor: pointer;
  }
  .size::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    border: calc(20px * var(--scale)) solid transparent;
    border-image: var(--h9, url('/assets/hover9_a@8x.png')) 80 fill stretch;
    image-rendering: pixelated;
    opacity: 0;
  }
  .size:hover::before,
  .size:focus-visible::before,
  .size.sel::before {
    opacity: 1;
  }
  .size.sel {
    opacity: 1;
  }
  .size.sel:hover::before {
    filter: brightness(0.93);
  }
  .u {
    text-decoration: underline;
  }

  /* ===== the item modal: page-offwhite lumpy panel over a darkened page ===== */
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 60; /* over the grain (50) */
    background: rgba(43, 40, 38, 0.55); /* ink-tinted dark, not black */
    display: flex;
    align-items: center;
    justify-content: center;
    padding: calc(16px * var(--scale));
  }
  /* the page fades to dark rather than snapping */
  @media (prefers-reduced-motion: no-preference) {
    .overlay {
      animation: overlay-in 0.22s ease-out;
    }
  }
  @keyframes overlay-in {
    from {
      background-color: rgba(43, 40, 38, 0);
    }
  }
  /* the panel IS the 9-slice: page-coloured fill, lumpy silhouette.
     modal9.png is 160x160 with 24 art-px corner cells (so the side tiles are
     a long 112 art px each); the 48px*scale border puts corners AND sides at
     exactly 2 css px per art px, and `repeat` never rescales the side tiles
     the way `round` did. */
  .modal {
    position: relative;
    box-sizing: border-box;
    width: 100%;
    /* wider than the centre column - the product shot is the point */
    max-width: min(calc(1060px * var(--scale)), 94vw);
    max-height: 88svh;
    overflow: auto;
    /* the overlay lives OUTSIDE .page, so set the floor size explicitly -
       otherwise everything silently inherits the browser's 16px default */
    font-size: var(--t-card);
    color: var(--ink);
    background: none;
    border: calc(48px * var(--scale)) solid transparent;
    /* @8x pre-scaled for crispness (1280px, slice 192 = 24 art px), same story
       as the hover skins. The ?v= query is a cache-buster - the browser clings
       to stylesheet border-images even through hard reloads, so bump the
       number after editing the art */
    border-image: url('/assets/modal9@8x.png?v=9') 192 fill repeat;
    image-rendering: pixelated;
    padding: calc(8px * var(--scale)) calc(12px * var(--scale)) calc(12px * var(--scale));
    transform: rotate(-0.6deg);
  }
  /* only the product-shot layout needs the full width */
  .modal:not(.duo) {
    max-width: calc(760px * var(--scale));
  }
  .m-actions {
    display: flex;
    align-items: center;
    gap: calc(24px * var(--scale));
  }
  .m-actions .cta {
    flex: none;
  }
  /* item step: big fixed figure column, roomy gutter, info stack on the right */
  .modal.duo {
    display: grid;
    grid-template-columns: minmax(0, calc(360px * var(--scale))) 1fr;
    column-gap: calc(56px * var(--scale));
    align-items: center;
    text-align: left;
  }
  /* the shirt shots are detailed landscape mockups with high-res sprites - give
     them a wider figure column + less padding so the designs read bigger */
  .modal.duo.wide-fig {
    grid-template-columns: minmax(0, calc(460px * var(--scale))) 1fr;
  }
  .modal.wide-fig .m-fig {
    padding: calc(8px * var(--scale));
  }
  .modal.wide-fig .m-fig img {
    max-height: calc(400px * var(--scale));
  }
  .modal:focus {
    outline: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .modal {
      animation: modal-in 0.14s ease-out;
    }
  }
  @keyframes modal-in {
    from {
      opacity: 0;
      transform: rotate(-0.6deg) translateY(8px);
    }
  }
  .modal-x {
    position: absolute;
    top: 0;
    right: 0;
    font-family: inherit;
    font-size: var(--t-card);
    color: var(--ink);
    background: none;
    border: none;
    /* generous hitbox - the visible x is small but the button isn't */
    padding: calc(14px * var(--scale)) calc(20px * var(--scale));
    opacity: 0.45;
    cursor: pointer;
  }
  .modal-x:hover {
    opacity: 0.8;
  }

  .m-fig {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  /* amazon-energy product shot: a central focus, but with air around it */
  .m-fig {
    padding: calc(24px * var(--scale));
  }
  .m-fig img {
    display: block;
    width: 100%;
    height: auto;
    max-height: calc(300px * var(--scale));
    object-fit: contain;
  }
  /* the info stack: name+info sit tight as a pair, then generous steps
     between the option/address/action groups */
  .m-body {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: calc(22px * var(--scale));
    padding-block: calc(8px * var(--scale));
    min-width: 0;
  }
  .m-body.center {
    align-items: center;
    text-align: center;
  }
  .m-name {
    margin: 0;
    font-size: var(--t-title);
    line-height: 1.05;
  }
  /* the customs explainer, opened from the link above the grid */
  .modal.customs-pop {
    max-width: min(calc(960px * var(--scale)), 94vw);
  }
  .customs-info {
    line-height: 1.35;
  }
  .customs-info .m-name {
    padding-right: 1em; /* clear of the x */
  }
  .customs-info p,
  .customs-info ul {
    margin: 0;
  }
  .customs-info > p:not(.m-name),
  .customs-info li {
    color: rgba(80, 75, 73, 0.75);
  }
  .customs-info b {
    font-weight: inherit;
    color: var(--ink);
  }
  .customs-info ul {
    list-style: '- ';
    padding-left: 1em;
    display: grid;
    gap: calc(12px * var(--scale));
  }
  /* "check it out on steampowered.com" - lead-in in lighter gray, only the
     domain underlined (ink text, light gray underline), doodled out-arrow */
  .m-link {
    margin-top: calc(-14px * var(--scale)); /* tight under the name */
    display: inline;
    color: var(--ink);
    text-decoration: none;
    line-height: 1.3;
  }
  .m-link-pre {
    color: rgba(80, 75, 73, 0.45);
  }
  .m-link-dom {
    white-space: nowrap; /* keeps the arrow on the domain's line */
    text-decoration: underline;
    text-decoration-color: rgba(80, 75, 73, 0.3);
    text-underline-offset: 0.14em;
  }
  .m-ext {
    display: inline-block;
    width: calc(18px * var(--scale));
    height: auto;
    aspect-ratio: 18 / 17;
    margin-left: calc(8px * var(--scale));
    vertical-align: -0.05em;
    opacity: 0.75;
  }
  /* hover: the whole line perks up */
  .m-link:hover .m-link-pre {
    color: rgba(80, 75, 73, 0.7);
  }
  .m-link:hover .m-link-dom {
    text-decoration-color: rgba(80, 75, 73, 0.65);
  }
  .m-link:hover .m-ext {
    opacity: 1;
  }
  .m-info {
    margin: calc(-12px * var(--scale)) 0 0; /* tight against the name/link */
    line-height: 1.3;
    opacity: 0.75;
    max-width: 34ch;
  }
  /* the m-link pushes m-info down when both exist; keep the pair tight */
  .m-link + .m-info {
    margin-top: calc(-6px * var(--scale));
  }
  /* the country-block note, sitting just under the blurb: greyer than the blurb,
     but readable, since it's the only reason there's no order button */
  .m-unavailable {
    margin: calc(4px * var(--scale)) 0 0;
    line-height: 1.3;
    color: rgba(80, 75, 73, 0.55);
    max-width: 34ch;
  }
  .m-countries {
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    color: inherit;
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: rgba(80, 75, 73, 0.3);
  }
  .m-countries:hover {
    text-decoration-color: rgba(80, 75, 73, 0.65);
  }
  .m-country-list {
    display: block;
  }
  .m-note {
    margin: 0;
    line-height: 1.3;
    color: rgba(80, 75, 73, 0.55);
    max-width: 44ch;
  }

  /* ===== the shipping modal (fillout card, jam-gam-ified): identity header
     row, address rows as the main block, note + action footer ===== */
  .addr-body {
    width: 100%;
    max-width: calc(620px * var(--scale));
    margin-inline: auto;
    align-items: stretch;
    text-align: left;
  }
  .addr-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: calc(20px * var(--scale));
    flex-wrap: wrap;
  }
  .addr-who {
    margin: 0;
    color: rgba(80, 75, 73, 0.55);
    min-width: 0;
  }
  .ships-note {
    padding-inline: calc(10px * var(--scale)); /* in line with the address rows */
  }
  .addr-row .from-us {
    display: block;
    opacity: 0.6;
  }
  .addr-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: calc(28px * var(--scale));
    margin-top: calc(6px * var(--scale));
  }
  .addr-foot .m-note {
    flex: 1 1 auto;
    max-width: 30ch;
  }
  .addr-foot .cta {
    flex: none;
  }
  .addr-list {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: calc(6px * var(--scale));
    width: 100%;
  }
  .addr-row {
    font-family: inherit;
    font-size: inherit;
    color: var(--ink);
    text-align: left;
    background: none;
    border: none;
    padding: calc(6px * var(--scale)) calc(10px * var(--scale));
    opacity: 0.55;
    cursor: pointer;
    display: flex;
    align-items: baseline;
    gap: calc(10px * var(--scale));
    line-height: 1.25;
  }
  .addr-row:hover {
    opacity: 0.85;
  }
  .addr-row.on {
    opacity: 1;
  }
  /* the customs box has to be read before the order button works, so it isn't
     faded like an unpicked address */
  .addr-row.customs {
    opacity: 1;
    max-width: 44ch;
  }
  .m-body:not(.addr-body) .addr-row.customs {
    padding-inline: 0; /* lines up with the text around it */
  }
  /* the drawn checkbox at 1 css px per art px (x --scale), same as the pencil.
     the art is 36x36: a 30x30 box in the bottom left, plus 6px of room for the
     tick to poke out past the top right corner */
  .addr-row .mark {
    flex: none;
    align-self: flex-start;
    position: relative;
    width: calc(30px * var(--scale));
    height: calc(30px * var(--scale));
  }
  .addr-row .mark::before,
  .addr-row .mark::after {
    content: '';
    position: absolute;
    left: 0;
    bottom: 0;
    width: 120%;
    height: 120%;
    background: url('/assets/check_off.png') center / 100% 100% no-repeat;
    image-rendering: pixelated;
  }
  /* the ticked art is always loaded, so the first tick doesn't blink */
  .addr-row .mark::after {
    background-image: url('/assets/check_on.png');
    opacity: 0;
  }
  .addr-row.on .mark::before {
    opacity: 0;
  }
  .addr-row.on .mark::after {
    opacity: 1;
  }
  /* shipping needs a phone number on the label; flag addresses missing one */
  .addr-row .no-phone {
    color: var(--accent);
    white-space: nowrap;
  }
  .m-games {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: calc(20px * var(--scale));
  }
  .m-games img {
    width: var(--w, auto);
    max-height: calc(90px * var(--scale));
    max-width: calc(120px * var(--scale));
  }

  /* the order button: the imin look, skinned with the button9 9-slice art
     (dark lumpy slab, aseprite-editable) so the label stays dynamic without
     resorting to plain CSS chrome */
  .cta {
    font-family: inherit;
    font-size: var(--t-card);
    color: #fbfbfb;
    line-height: 1;
    background: none;
    border: calc(16px * var(--scale)) solid transparent;
    border-image: url('/assets/button9@8x.png?v=1') 80 fill stretch;
    image-rendering: pixelated;
    padding: 0 calc(10px * var(--scale));
    cursor: pointer;
    opacity: 0.85;
    margin-top: calc(4px * var(--scale));
  }
  .cta:hover {
    opacity: 1;
  }
  .cta:disabled {
    opacity: 0.4;
    cursor: default;
  }

  /* narrow screens: the two columns stack, the picture centered over the text */
  @media (max-width: 599px) {
    .modal.duo {
      display: flex;
      flex-direction: column;
      align-items: center;
      row-gap: calc(20px * var(--scale));
    }
    .modal.duo .m-body {
      width: 100%;
    }
    /* the page stays put behind an open popup */
    :global(html:has(.overlay)) {
      overflow: hidden;
    }
    .modal,
    .modal:not(.duo) {
      max-width: 100%;
      max-height: 94svh;
      border-width: 28px;
      padding: 0;
      overscroll-behavior: contain;
    }
    /* the x stays in reach while a long popup scrolls */
    .modal-x {
      position: sticky;
      z-index: 2;
      display: block;
      height: 44px;
      width: 44px;
      padding: 0;
      margin: 0 0 -44px auto;
    }
    .modal.duo .modal-x {
      margin-bottom: calc(-44px - 14px * var(--scale)); /* and the row gap */
    }
    .modal.duo {
      row-gap: calc(14px * var(--scale));
    }
    .modal.duo > * {
      flex: none; /* scroll when it's tall, never squash */
      max-width: 100%;
    }
    .modal .m-fig,
    .modal.wide-fig .m-fig {
      padding: 0 44px; /* clear of the x */
    }
    .modal .m-fig img,
    .modal.wide-fig .m-fig img {
      max-height: calc(190px * var(--scale));
      width: var(--w, 100%); /* its natural size, known before it loads */
      max-width: 100%;
    }
    .m-body {
      gap: calc(15px * var(--scale));
      padding-block: 0;
    }
    /* all six shirt sizes on one line */
    .sizes {
      gap: calc(4px * var(--scale));
    }
    .size {
      min-width: 40px;
      height: 44px;
      padding: 0 calc(6px * var(--scale));
    }
    /* full-size tap targets */
    .addr-row {
      min-height: 44px;
      box-sizing: border-box;
      padding-inline: 0;
    }
    .ships-note {
      padding-inline: 0;
    }
    .addr-foot {
      flex-direction: column;
      align-items: flex-start;
      gap: calc(18px * var(--scale));
    }
    .cta {
      min-height: 48px;
    }
  }
</style>
