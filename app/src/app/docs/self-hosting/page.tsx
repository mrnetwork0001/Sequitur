import type { Metadata } from "next";
import { SEQUITUR_PROGRAM_ID } from "../../../lib/config";
import { SCRIPT } from "../../../components/docs/facts";
import { A, B, C, Callout, DocArticle, H2, H3, P, Pre, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "Self-hosting and deployment" };

export default function SelfHosting() {
  return (
    <DocArticle
      href="/docs/self-hosting"
      title="Self-hosting and"
      accent="deployment."
      lead={
        <>
          <strong>Running Sequitur takes three pieces: the escrow program on a cluster, the Next.js app pointed at it, and the bots on a machine that stays up.</strong>{" "}
          Localnet mirrors mainnet with the real PREDICT binary; devnet needs an SBPF v3 build that the deploy script does not produce yet.
        </>
      }
    >
      <H2 id="local">Run it locally</H2>
      <Pre label="from the repo root">{`npm install && (cd app && npm install)
anchor build
npm run fetch-programs              # once: dumps PREDICT + Metaplex from mainnet into tests/fixtures/
npm run localnet                    # terminal 1: validator with PREDICT, Metaplex, a USDC stand-in and Sequitur
npm run seed                        # terminal 2: registry, demo pairs and sample trades
cp app/.env.example app/.env.local  # defaults to localnet
npm run dev                         # http://localhost:3000
npm run bots                        # terminal 3: keeper, resolver and live rounds (ROUNDS=off to skip)
npm run seed:oracle                 # optional: two Pyth-condition pairs`}</Pre>
      <P>
        <C>scripts/localnet.sh</C> loads PREDICT at its mainnet address, puts a local stand-in mint at the mainnet USDC address with a mint authority in <C>.localnet-keys/</C>, and deploys Sequitur upgradeable by your CLI keypair, so the app’s config is the same as mainnet’s. On localnet, Pyth prices are read from mainnet.
      </P>
      <Pre label="tests">{`npm run test:rust   # unit tests for the escrow state
npm run test:e2e    # full lifecycle against the official PREDICT binary`}</Pre>

      <H2 id="env">Environment variables</H2>
      <P>
        <C>NEXT_PUBLIC_*</C> values are compiled into the browser bundle at build time, so changing one needs a rebuild. The template is <C>app/.env.example</C>.
      </P>
      <Table
        min={720}
        head={["Variable", "Default", "What it does"]}
        rows={[
          [<C key="1">NEXT_PUBLIC_CLUSTER</C>, "localnet", <>localnet, devnet or mainnet (mainnet-beta also works). Anything else falls back to localnet. Off mainnet it enables the faucet, the test wallet and the quick test pair.</>],
          [<C key="2">NEXT_PUBLIC_SOLANA_RPC</C>, "The cluster’s public RPC (127.0.0.1:8899 on localnet)", "RPC for the browser and server. Public devnet and mainnet RPCs rate-limit the calls the app makes; use a dedicated one."],
          [<C key="3">NEXT_PUBLIC_USDC_MINT</C>, "Mainnet USDC on localnet and mainnet; PREDICT’s mock on devnet", "Collateral mint."],
          [<C key="4">NEXT_PUBLIC_KEEPER_ADDRESS</C>, "unset", <>Keeper wallet whose memos the app reads. Unset: the browser asks <C>/api/bots</C>, which reads the server keys.</>],
          [<C key="5">NEXT_PUBLIC_RESOLVER_ADDRESS</C>, "unset", "Same, for the resolver. With neither address nor keys, autopilot panels say the autopilot isn’t configured."],
          [<C key="6">NEXT_PUBLIC_SITE_URL</C>, <>https://$VERCEL_URL, else http://localhost:3000</>, "The site’s origin, used for absolute Open Graph URLs. Set it to the public domain or share-card previews point at the wrong host."],
          [<C key="7">NEXT_PUBLIC_PYTH_RPC</C>, "The cluster RPC; public mainnet on localnet", "Where Pyth accounts are read."],
          [<C key="8">NEXT_PUBLIC_TRUSTED_CREATORS</C>, "empty", "Comma-separated creator wallets. Empty: every pair is listed as verified. Set: other creators’ pairs are tagged Unverified creator and hidden behind Show unverified; featured pairs always count as trusted."],
          [<C key="9">NEXT_PUBLIC_PRIORITY_FEE_MICROLAMPORTS</C>, "50,000 on mainnet, 0 elsewhere", "Priority fee per compute unit on user transactions."],
          [<C key="10">SEQUITUR_KEY_&lt;NAME&gt;</C>, "unset", <>Server only. A keypair as a JSON byte array, for hosts without a keys folder. <C>RESOLVER</C> enables Launch with a Pyth condition and <C>/api/bots</C>; <C>FAUCET</C> enables the devnet SOL fallback; <C>KEEPER</C> lets <C>/api/bots</C> and cards find the keeper.</>],
          [<C key="11">SEQUITUR_KEYS_DIR</C>, <><C>../.&lt;cluster&gt;-keys</C> from the app folder</>, "Server only. Folder of keypair files (keeper, resolver, faucet, usdc-mint-authority, authority). Env keys win over files."],
          [<C key="12">SOLANA_RPC_URL</C>, "NEXT_PUBLIC_SOLANA_RPC", "Server only. RPC for the faucet and the condition route."],
          [<C key="13">PYTH_RPC_SERVER</C>, "NEXT_PUBLIC_PYTH_RPC", "Server only. RPC for /api/pyth and /api/rounds."],
          [<C key="14">NEXT_DIST_DIR</C>, ".next", "Build output folder, so a second build can run next to a live server."],
        ]}
      />
      <H3>Bots and scripts</H3>
      <Table
        min={640}
        head={["Variable", "Default", "What it does"]}
        rows={[
          [<C key="1">KEEPER_SECONDS</C>, `${SCRIPT.keeperSeconds}`, "Seconds between keeper checks."],
          [<C key="2">OBS_SECONDS</C>, `${SCRIPT.obsSecondsLocal} on localnet, ${SCRIPT.obsSecondsElse} elsewhere`, "Seconds between price snapshots."],
          [<C key="3">RESOLVER_SECONDS</C>, `${SCRIPT.resolverSeconds}`, "Seconds between resolver checks."],
          [<C key="4">KEEPER_MAX_USDC</C>, `${SCRIPT.maxFixLocal} on localnet, ${SCRIPT.maxFixElse} elsewhere`, "Largest buy per fix, in USDC."],
          [<C key="5">PYTH_GRACE_SECONDS</C>, `${SCRIPT.pythGraceSeconds}`, "How long after expiry to wait for a fresh Pyth price before using the latest one."],
          [<C key="r1">ROUNDS</C>, "on (off on mainnet)", "Set to off to stop launching live rounds."],
          [<C key="r2">ROUND_MINUTES, ROUND_SLOW_MINUTES</C>, "6, 30", "Market A’s life when the resolver holds at least ROUND_FAST_SOL, and when it holds less."],
          [<C key="r3">ROUND_FAST_SOL, ROUND_MIN_SOL</C>, "5, 0.3", "SOL the resolver needs for fast rounds, and below which rounds pause."],
          [<C key="r4">ROUND_LEAD_SECONDS</C>, "75", "The next round launches when the newest open one has this long left."],
          [<C key="r5">ROUND_SEED_A, ROUND_SEED_BRANCH</C>, "2000 and 1500 on localnet, 300 and 250 elsewhere", "Seed liquidity per round, in USDC. Recovered after settlement."],
          [<C key="r6">ROUND_FRESH_SECONDS</C>, "300", "A Pyth feed must have published this recently to be used in a round."],
          [<C key="r7">ROUNDS_SECONDS</C>, "10", "Seconds between checks of the rounds loop."],
          [<C key="6">BOTS_MAINNET</C>, "unset", "Must be yes for the bots to start on mainnet."],
          [<C key="7">ORACLE_MINUTES</C>, "12", "Expiry of the short pair seed:oracle creates."],
          [<C key="8">RPC_URL, DEPLOY_KEYPAIR, PRIORITY_MICROLAMPORTS, CONFIRM</C>, "public RPC, ~/.config/solana/id.json, 0 devnet / 200,000 mainnet, unset", "scripts/deploy.sh. CONFIRM=\"deploy mainnet\" skips the typed prompt."],
        ]}
      />

      <H2 id="program">Deploy the program</H2>
      <P>
        The program ID is <C>{SEQUITUR_PROGRAM_ID.toBase58()}</C> on every cluster. <C>npm run deploy:devnet</C> runs <C>scripts/deploy.sh</C>: it checks that the keypair matches <C>declare_id!</C>, checks the deployer’s balance against rent, deploys with <C>--max-len</C> set to the exact file size on a first deploy (and <C>--use-rpc</C> on devnet), then initialises the registry with the deployer as admin.
      </P>
      <Callout label="Devnet needs SBPF v3, and the script does not do it yet" tone="warn">
        <p>
          Devnet now only accepts programs built for SBPF v3. The deployed devnet program was built with Agave 4.1.2’s <C>cargo-build-sbf --arch v3</C> and deployed with the 4.1.2 <C>solana</C> CLI using <C>--max-len 480000</C>. The default CLI 2.1.0 cannot parse v3 ELF files. <C>scripts/deploy.sh</C> has not been updated for any of this: it uses whatever <C>solana</C> is on your PATH, expects <C>anchor build</C> output, and sizes the program to the file. Until it is, deploy to devnet by hand.
        </p>
      </Callout>
      <Pre label="devnet, by hand (the shape of what was run)">{`export PATH="$HOME/.local/share/solana/install/releases/4.1.2/solana-release/bin:$PATH"
cargo-build-sbf --manifest-path programs/sequitur/Cargo.toml --arch v3
solana program deploy target/deploy/sequitur.so \\
  --program-id target/deploy/sequitur-keypair.json \\
  --max-len 480000 -u devnet --use-rpc
cd app && NEXT_PUBLIC_CLUSTER=devnet NEXT_PUBLIC_SOLANA_RPC=<your rpc> \\
  ADMIN_KEYPAIR=~/.config/solana/id.json npx tsx scripts/init-registry.mts`}</Pre>
      <P>
        <C>npm run deploy:mainnet</C> also asks you to type <C>deploy mainnet</C>. After any mainnet deploy, consider moving the upgrade authority to a multisig, as the script prints.
      </P>

      <H2 id="vercel">Host the app</H2>
      <UL>
        <li>On Vercel, set <B>Root Directory</B> to <C>app</C>.</li>
        <li>Set <C>NEXT_PUBLIC_CLUSTER</C>, <C>NEXT_PUBLIC_SOLANA_RPC</C>, <C>NEXT_PUBLIC_KEEPER_ADDRESS</C>, <C>NEXT_PUBLIC_RESOLVER_ADDRESS</C> and <C>NEXT_PUBLIC_SITE_URL</C>.</li>
        <li>Optionally set <C>SEQUITUR_KEY_RESOLVER</C> (Pyth conditions in Launch) and <C>SEQUITUR_KEY_FAUCET</C> (SOL fallback for the faucet) as server secrets.</li>
        <li>The share-card route reads fonts from <C>app/assets/fonts</C> and a backdrop from <C>app/public/art</C>; <C>next.config.ts</C> ships them with the route.</li>
      </UL>
      <H3>Bots</H3>
      <P>
        The bots are a loop that never exits, so they cannot run as serverless functions. Run <C>npm run bots</C> on a long-lived machine with the same cluster and RPC env and the keys folder (or the <C>SEQUITUR_KEY_*</C> vars), and point the app’s <C>NEXT_PUBLIC_KEEPER_ADDRESS</C> and <C>NEXT_PUBLIC_RESOLVER_ADDRESS</C> at the addresses it prints.
      </P>

      <H2 id="bites">Things that will bite you</H2>
      <UL>
        <li><B>SBPF v3 on devnet</B>, above. A program built or deployed with the 2.x toolchain is rejected or cannot be read.</li>
        <li><B>Public RPC limits.</B> The public devnet endpoint answers 429 to bursts of <C>getParsedTransactions</C>, which the portfolio, cards and bot log all use. Use a dedicated RPC.</li>
        <li><B>Thin pools.</B> The PREDICT faucet gives 1,000 test USDC per wallet per hour, so devnet pools stay small and prices move a lot; see the <A href="/docs/price-impact">price-impact guard</A>.</li>
        <li><B>Devnet airdrops fail often.</B> Without a <C>faucet</C> key, new wallets may get USDC but no SOL to pay fees.</li>
        <li><B>Rebuild after env changes.</B> <C>NEXT_PUBLIC_*</C> values are baked in at build time.</li>
        <li><B>Bots down means stale history.</B> No snapshots, flat charts, and Pyth conditions that never settle.</li>
        <li><B>Keys per cluster.</B> The keys folder is chosen by cluster (<C>.localnet-keys</C>, <C>.devnet-keys</C>, <C>.mainnet-keys</C>); switching clusters switches bot wallets.</li>
        <li><B>PREDICT’s minimum.</B> Markets must run at least 5 minutes.</li>
      </UL>

      <H2 id="map">Repository map</H2>
      <Table
        min={600}
        head={["Path", "Contents"]}
        rows={[
          [<C key="1">programs/sequitur</C>, "The Anchor escrow: lib.rs, state.rs, errors.rs, instructions/"],
          [<C key="2">idls/pm_amm.json</C>, "PREDICT’s official IDL, used by declare_program!"],
          [<C key="3">app/src/lib</C>, "config, predict (PDAs, decoding, quotes, builders), pm-math, sequitur, flows, pairs, pnl, card, bots, tx, server-keys"],
          [<C key="4">app/src/app</C>, "Routes: landing, (app)/markets, portfolio, launch, card, docs, and api/"],
          [<C key="5">app/src/components</C>, "Views, the trade ticket, autopilot panels, wallet kit, charts, docs chrome"],
          [<C key="6">app/scripts</C>, "bots, seed-demo, seed-oracle, init-registry, e2e-lifecycle, import-art"],
          [<C key="7">scripts</C>, "localnet.sh, fetch-programs.sh, deploy.sh, usdc-fixture.py"],
          [<C key="8">tests/fixtures</C>, "PREDICT and Metaplex binaries dumped from mainnet for localnet"],
        ]}
      />
    </DocArticle>
  );
}
