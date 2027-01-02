import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync,readdirSync,mkdirSync,writeFileSync,appendFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
// The reused provider executes only after its independently frozen bytes pass.
const provider=new URL('./scheduler-current-runtime/verify.mjs',import.meta.url);
assert.ok(lstatSync(provider).isFile()&&!lstatSync(provider).isSymbolicLink(),'regular frozen verifier provider');
assert.equal(createHash('sha256').update(readFileSync(provider)).digest('hex'),'ab1803f8088fcfb0e3a5e30ee4288afd136e881f15938a0b5cef7b64bf285530','frozen verifier provider before import');
const {sourceRecords,verifyBaselines,QUALIFICATION,CURRENT_QUALIFICATION}=await import(provider.href);

export const POLICY=Object.freeze({
 repository:'jorgeasenrivera/lead-performance-calculator',pullRequest:521,branch:'codex/scheduler-combined-webkit-proof',
 base:{commit:'720e28ed0a2e108bcfb71e440004cc971c38ca6e',tree:'083e5a7fe8e6c0968441ba011c638866ed018995'},
 eventBaseSnapshot:{commit:'4540534c1fe51a4fde6fb7a4cc6c48f68379ad67',tree:'82789729c1741d0c9ef6421e677c5e9bb7748178'},
 current:{commit:'2a26e49ba54f96bf6db7f65a926f114b44cc0cfb',tree:'adcf4b228621bf446c4593d40103d0205dce705f'},
 historical:{commit:'710cc8d78d0363856df2f9000162923859434b73',tree:'cb676324c5c3b1fd7cbbc90e6d93745bdc52855e'},
 qualification:['.github/workflows/manager-spacing.yml','.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs'],
 manifest:{path:'scripts/search-runtime.sha256',sha256:'5cc466b968535b7544c0885c91ca68fcdc718c50bd31df87d58478082e35c78c'},
});
// The two-parent source anchor keeps the reviewed Sage application and
// current shared-main changes intact. Only these two CI files may follow it.
export const PARITY_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:524,branch:'codex/scheduler-hero-calendar-parity-20261117',
 base:{commit:'08211512bde8ef541ecad2d5a603cd37e83dc8da',tree:'feef1f5c29f3d839afdb3528074b74159a7c6b85'},
 current:{commit:'f404e7c998f32cbd063bfd6bbf6b54ddb3b26cec',tree:'8df21db3c305d9551b11dc88a6cbf7f569d76842',
  parents:['5d508b86be1e35f7f25b144b85fe7800d1105bda','08211512bde8ef541ecad2d5a603cd37e83dc8da'],
  definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Current application bytes are the reviewed Service-total PR, not the historical fixture.
export const SERVICE_TOTALS_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:527,branch:'claude/project-thread-i2fcpc',
 base:{commit:'7221c4fc7110e327c916624a9b1f7fe284f37791',tree:'f971d61e51a8e3d8ce9cf7701c186a277681634f'},
 current:{commit:'c6b6d4164b3eda7f4d1a25400e74151f06b545be',tree:'3fb6726cd47554607ed68c709b484ca4360b7fba'},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Qualify the actual reviewed People application tree composed on live main with no source substitution.
export const PEOPLE_SERVICE_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:529,branch:'codex/people-service-credits',
 base:{commit:'f4b8f22453d10c5d342b2947a10d8fa94ba7f70e',tree:'8e1bc7ba7f0132280733340fff13f0ce46a46d95'},
 current:{commit:'de5d6fb07fdc54d1f7cc7a8bdaa1523d5cf1e002',tree:'5a1a5b35f06ae52e0c75f750fcedbb30c781ff56',
  parents:['5e013fc694b31f21b4d7c68ef834b18dd61cb28d','f4b8f22453d10c5d342b2947a10d8fa94ba7f70e'],
  definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Verify the actual Duet #531 app composed on the pinned main, independently of the frozen historical run.
export const DUET_STORE_CARD_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:531,branch:'claude/project-thread-i2fcpc',
 base:{commit:'636521e003481b823ae4d73543868c52cb69977b',tree:'b5bc508dc7d0b76e25fb23c0a9619510894c9fdb'},
 current:{commit:'a54a60e05806d43d1d5cd18c46152eed7b6678c5',tree:'33f6afd1be2257734434e8050973a64d8f792360',parents:['c66d16532145c736b85d1cbee6b391f84587e75e','636521e003481b823ae4d73543868c52cb69977b']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Verify the actual approved Rooms copy app, independently of the frozen historical run.
export const ROOMS_HINT_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:533,branch:'codex/rooms-live-floor-hint',
 base:{commit:'2b2fda912107e2071cc0a2e281bfe3cd2cfb61d1',tree:'6202d0a287825ccb761689ba576ba6510acc5952'},
 current:{commit:'b75e10f7b50674554d65f78f8ef647192e3b0b63',tree:'9f8203c52df7eb1a95d2cf038372961d8938f2da',parents:['c60cfe15f9971c16cdc4d54e0b4d97b8e2a91438','2b2fda912107e2071cc0a2e281bfe3cd2cfb61d1'],
  definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Verify the actual Duet #535 wording-only source on pinned main, independently of the frozen historical run.
export const DUET_COPY_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:535,branch:'claude/project-thread-gfqvq0',
 base:{commit:'733812f44a2032f93fefa169dbb33d6ee9c590b9',tree:'7dee4483d90723163600ed9a417a6f1f2e295508'},
 current:{commit:'57406343a43422fe5cab78553b5affa640b3c873',tree:'fcbff90eaead98199cf1ba1071c2a6b664287390',parents:['d5cd927050f359e4ebeb0b75ed2306ee51206ed1']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Verify the actual approved People/Scheduler copy app, independently of the frozen historical run.
export const PEOPLE_SCHEDULER_COPY_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:536,branch:'codex/people-scheduler-copy',
 base:{commit:'8d3da0f732b5f2003e880f3cff6e1114f3a0d740',tree:'b74b410d0ab9e29d76e57984676bf3ce42c9f3a8'},
 current:{commit:'d13813fefa9d5fd244431b9dde60dce324b56c8f',tree:'c3794223c3ed1e963dc02ad8c24eb7a8aa2f464d',parents:['8d3da0f732b5f2003e880f3cff6e1114f3a0d740']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Verify the actual Sage #538 store-hero source on pinned main, independently of the frozen historical run.
export const STORE_HERO_LAYOUT_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:538,branch:'claude/project-thread-khhfx0',
 base:{commit:'58360cf8721f9a7ed0bbad30233e38cec29f561a',tree:'cc833f3c029b55f92244c9ca3f8044eb8d9dd703'},
 current:{commit:'0a017c582e0136c3252edf7ae189f66f11b389c7',tree:'263c8a4e4d1925d4d65717b45dafc90a1f857031',parents:['480b3b27a08f430fc785a180708be314e8993966'],
  definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Verify the actual approved Calendar app, independently of the frozen historical run.
export const MANAGER_PAGES_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:540,branch:'codex/manager-pages-pix-20261118',
 base:{commit:'50d65152638e5967247a0526d58a52f1d1f8361f',tree:'b27daff3119c85ab058f9eb22dba1f10e9547881'},
 current:{commit:'eb62d2cce4513190f9f79c87791d589f684d1a80',tree:'053d4efb6f5a92f209b703d822b42a0d2fe8b60d',parents:['4b89c0bb88482f11864828bc1bcb008427b4c807','50d65152638e5967247a0526d58a52f1d1f8361f'],
  definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Verify this exact Rooms source while retaining the frozen historical runtime.
export const STORE_ROOM_VISIBILITY_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:541,branch:'claude/sage-view-toggles-n72trw',
 base:{commit:'855d6d8f1c6c55fe71fa8329aad197b07cf4486d',tree:'c0fe6ddbc916856d44fb08dc9f4b1795a6b002eb'},
 current:{commit:'7b78216aab20993a84392d3911ddfe1eaa0a0bf0',tree:'86ea8a8d285dc64bd5d6558c3dbcb4f987ed451e',parents:['c2ed0bd5f14d165d7fda138a647eb00e398314aa']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Verify the actual approved motion kit app, independently of the frozen historical run.
export const MOTION_KIT_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:543,branch:'claude/project-thread-iu4k4x',
 base:{commit:'ad34b191a69e5d86276d0ef383d5c60e42d3a2b3',tree:'3b144282c36d7960848e10f7d71037aae66c9ed4'},
 current:{commit:'4e83e4ac0d9aed152b44f1a6cd67e7dab83b5fa0',tree:'846ae3e1147795fbb72efe3b7eed8b2387274905',parents:['7fad21f2cf6e5d6e1d4e531a2cf36472741aac9d'],
  definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Run the reviewed print-copy source without modifying the historical fixture.
export const MONTH_END_RECAP_COPY_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:549,branch:'claude/project-thread-u2l0e2',
 base:{commit:'b0a4fbae23ee97d3d3be87727d068df06c00e1f6',tree:'282b528bb3ea582f4be3bb4ad9d7a5308eeff99b'},
 current:{commit:'a80aef15bdbcecc1db77b1d951992fca24894c1f',tree:'95b4710a03012e4e3ad9049bf048098485b86136',parents:['69f0fde7ad4b89301e0945be8cb53e99880fd36e','276cbec2fe43715fbe38a49b3421bf6caea3bfbd'],
  definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Qualify the reviewed font swap without replacing the historical assets.
export const SAGE_FONT_PAIR_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:550,branch:'claude/project-thread-5t4jtd',
 base:{commit:'f23475b5b859ca88fc2cd188c4fc0d3f4765454d',tree:'a8e6c2738f21a1a06545f6d6089326b7624cd53a'},
 current:{commit:'5df6c722cc4d00f7f470c711cb14b33666dd6335',tree:'e85e00767551e15275c2d0afe630fc50b849abda',
  parents:['56ba670a49847fd3e7086bdfe37350510ebf4d1c','f23475b5b859ca88fc2cd188c4fc0d3f4765454d'],
  definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// The reviewed anchor includes the freshness driver; only CI wiring may follow it.
export const HERO_FRESHNESS_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:554,branch:'claude/project-thread-u2l0e2',
 base:{commit:'643c9ea1e75bd7f3ec783d047bab6593426c4b10',tree:'6e00837841b528064efcce3955dd03f4b98cb5c1'},
 current:{commit:'6cb1047c54f10154affa3acef9580c1a63ac1eee',tree:'53c3d6b5ab23ab7935d2b19b75b9181a9fa9f3d2',parents:['643c9ea1e75bd7f3ec783d047bab6593426c4b10']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Qualify the reviewed print source and fixture hashes without changing the frozen runtime.
export const MONTH_END_RECAP_PRINT_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:555,branch:'claude/project-thread-u2l0e2',
 base:{commit:'a2e87863a158d089158263256b59b60135c1899d',tree:'91a4af619a0c81a7951e414b91dd403380e697ec'},
 current:{commit:'446205e416981ea190a4f8d1c773d83cb4c645e2',tree:'08b0cc112efb02866d968f2f54b4fe2b08859cea',parents:['95cbffd7c3bc002f54a02065cb9c52162e18cd64']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Qualify the reviewed mobile report source while preserving the frozen runtime.
export const MOBILE_DAILY_REPORT_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:558,branch:'codex/mobile-manager-daily-activity',
 base:{commit:'5fadca6a22d0df7aeb610416eaecc311626683eb',tree:'9e7a4859152933d8cfe9308b70f2bf1123b0826f'},
 current:{commit:'989289fce40f7f16275c123a66b927e67e2f0c31',tree:'bf65f2fb03b802d89d18ef750858a9f3cef1ce76',parents:['6e9a47e873f01d671a3189a0b775e29d3e885ff7'],definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Only the approved phone Daily Activity source is used by this current lane.
export const MOBILE_DAILY_SUMMARY_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:559,branch:'codex/mobile-manager-activity-summary',
 base:{commit:'21cb2218cad85b0c324bf96ac1e810045ab138c4',tree:'4eda469bd15f940dbd2aa579a4c064a70486e52b'},
 current:{commit:'0a8a2cb1271b7711d7f2b7922c7c42ba3dfc4453',tree:'0dba7f8bc6144663ecc2c300c922fcd955fdf9a3',parents:['33a0f23f670d66a74d68808f75c08dc70650cafa']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Qualify the exact compact associate rows without changing the frozen lanes.
export const MOBILE_DAILY_ROWS_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:560,branch:'codex/mobile-manager-activity-rows',
 base:{commit:'2ae0eb09b214be32e6ea2aa3890a89465780a410',tree:'68dadc513da80b9e169945de99fff55a60748feb'},
 current:{commit:'55a440e26fcdd9005c8bc6259b2ff80d70dd3e22',tree:'c1f4bfaebf158943312261438d8ee377a660816b',parents:['2ae0eb09b214be32e6ea2aa3890a89465780a410']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
// Check the reviewed Rooms source and keep both frozen runtime lanes intact.
export const MOBILE_MANAGER_ROOMS_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:562,branch:'codex/mobile-manager-rooms',
 base:{commit:'034ba15698be308e84adbb9419625e9b478ffa74',tree:'8f0392aef905e2f499bb1dbf9dd7217f2bc2c4b7'},
 current:{commit:'a868d9a22759f9570a9e9137b32274fed38746d3',tree:'558214e2bac4b7e4bb20842ce53c0d9c6d813dc7',parents:['034ba15698be308e84adbb9419625e9b478ffa74']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
export const MOBILE_MANAGER_ROOMS_PARITY_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:564,branch:'codex/mobile-manager-rooms-parity',
 base:{commit:'4f3aa4a873d745063cb948bd4918d2d5195d4083',tree:'366e041f56f200aa5ff01d61df91e7c7fa032098'},
 current:{commit:'a301955ee0ec5f4d26a25ff992cc065b084cc767',tree:'92b9f9fc142f5a0060c247741d7b1a8084ea48cd',parents:['4f3aa4a873d745063cb948bd4918d2d5195d4083']},
 historical:POLICY.historical,qualification:POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
export const MOBILE_MANAGER_PILL_DOCK_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:565,branch:'codex/mobile-manager-pill-dock',
 base:{commit:'7f82e78263c4a4aa96a4bbe852eba2170febe5aa',tree:'fd441495f05ce0181cad97bcd1309e08a47e6ec3'},
 current:{commit:'c8ace8b5eea3a5ab16fd4aa47cadaf09ef88b5bf',tree:'198ed88d2e343ea1ec7b7c2c609d07c3659083fd',parents:['5e57aeef0169359bf22f253ded946f2f8096d101','7f82e78263c4a4aa96a4bbe852eba2170febe5aa']},
 historical:POLICY.historical,qualification:Object.freeze([...POLICY.qualification,'scripts/manager-nav-current/color-phone.mjs']),manifest:POLICY.manifest,
 requireMerge:true,
});
export const MOBILE_MANAGER_ASSOCIATE_CARD_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:566,branch:'codex/mobile-manager-associate-card',
 base:{commit:'20afb7359c1321005a64f41c7c18d65f8020cb8f',tree:'96c44ce30beed624fe82378b9ed97cd7295b7eb6'},
 current:{commit:'c1c0a488ad823ac7c255b8fc1c39438240f042f4',tree:'3cfb88f9cb11d59df4372ed3fa62bb4c0f9e2517',parents:['20afb7359c1321005a64f41c7c18d65f8020cb8f']},
 historical:POLICY.historical,qualification:MOBILE_MANAGER_PILL_DOCK_POLICY.qualification,manifest:POLICY.manifest,
 requireMerge:true,
});
export const MOBILE_MANAGER_DASHBOARD_HERO_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:567,branch:'codex/mobile-manager-dashboard-hero',
 base:{commit:'13852b9815887901b27bce03894d85d8d924f62f',tree:'f3267593e775d3e232a0550a2a88d4f436707f35'},
 current:{commit:'6998f614dab8b4e1350ca2b2f0e87d2e2d16caf5',tree:'d05b6409eb67b939830d957cff11122fabecbf31',parents:['075d70da833ac7cdcd660334aef0ce82fdf1c1d7']},
 historical:POLICY.historical,
 qualification:Object.freeze([...MOBILE_MANAGER_ASSOCIATE_CARD_POLICY.qualification,'scripts/hero-freshness.mjs','scripts/daily-sales-integrity-probe.mjs']),
 manifest:POLICY.manifest,requireMerge:true,
});
export const MOBILE_MANAGER_PEOPLE_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:569,branch:'codex/mobile-manager-associates-first',
 base:{commit:'19f22198275471ee008b281c8e37f185abcc96bd',tree:'c2d47f786ffad0619605eaf8bc2ef186e1acea55'},
 current:{commit:'f00eda5756b2e0ad96dfe129c307302ae18142d8',tree:'c63d629c53f51b4b4d182c26d7ff531e314defbd',parents:['19f22198275471ee008b281c8e37f185abcc96bd'],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/hero-freshness.mjs", "scripts/mobile-people-probe.mjs"]},
 historical:POLICY.historical,
 qualification:Object.freeze([...MOBILE_MANAGER_DASHBOARD_HERO_POLICY.qualification,'scripts/manager-nav-current/manager-spacing.mjs','scripts/mobile-people-probe.mjs']),
 manifest:POLICY.manifest,requireMerge:true,
});
export const MOBILE_MANAGER_TARGETS_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:573,branch:'codex/mobile-manager-targets',
 base:{commit:'8915efbb2f13edbbbfc3dbd448e3fe5b3edd3a77',tree:'4d2da828f44910147dca943d8ccdde55aaca7c12'},
 current:{commit:'42d838a3e363005c0ff6b94a121b705c21f379ce',tree:'0112a18bf27300e1286779710fce49c9587d00c5',parents:['8915efbb2f13edbbbfc3dbd448e3fe5b3edd3a77'],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/hero-freshness.mjs", "scripts/probe-scheduler-integration.mjs","docs/in-flight.md"]},
 historical:POLICY.historical,
 qualification:Object.freeze([...MOBILE_MANAGER_PEOPLE_POLICY.qualification,'scripts/manager-nav-current/manager-selector.mjs','scripts/probe-scheduler-integration.mjs','docs/in-flight.md']),
 workLogBlob:'880c9263ebd4aad51d110f20bf24b8f2338c9161',
 manifest:POLICY.manifest,requireMerge:true,
});
export const MOBILE_MANAGER_COACH_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:574,branch:'codex/mobile-manager-coaching-return',
 base:{commit:'054f87baff42f69494446d88fdaf27541bad1add',tree:'aec950b5b7cedf74bea14af2b5f0375535d15951'},
 current:{commit:'77543bae26b6d88b08dd10f9a1e31f9102ca2cb9',tree:'7343d6ce6a4cf84402fcb062d5d376b6a0c8dd56',parents:['054f87baff42f69494446d88fdaf27541bad1add'],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/hero-freshness.mjs", "docs/in-flight.md"]},
 historical:POLICY.historical,
 qualification:MOBILE_MANAGER_TARGETS_POLICY.qualification,
 workLogBlob:'bcc0d07d98e855e7e1d2fa82465510516d6e7107',
 manifest:POLICY.manifest,requireMerge:true,
});
export const MOBILE_MANAGER_IMPORT_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:575,branch:'codex/mobile-manager-import',
 base:{commit:'d3d4a161ffeb951d4d2f51de720526a882145d89',tree:'d5fbc947933b59eeb98f909d4fbd1871c5cb5b2b'},
 current:{commit:'38168fd65c5fed0572f8b5a566e5ca16e57d1df3',tree:'404058c57ac2f55989ab8ce8ee04f7ca57c64aab',parents:['d3d4a161ffeb951d4d2f51de720526a882145d89'],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/hero-freshness.mjs", "docs/in-flight.md"]},
 historical:POLICY.historical,
 qualification:MOBILE_MANAGER_COACH_POLICY.qualification,
 workLogBlob:'dc659c9f4eb4cf43f75ec38fe43623c7fa7281aa',
 manifest:POLICY.manifest,requireMerge:true,
});
export const SCHEDULER_PUBLISH_SPACING_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:570,branch:'claude/project-thread-fo7ee8',
 base:{commit:'7a4be969a08c7ce6a77ba66e5fb8010cb9c59b1e',tree:'2a15541d4a63d806f2a577482edb30614d418333'},
 current:{commit:'bf5a71fbfd9fa5718a2eef45c26d8c7e38af0c6d',tree:'0e74f27bbf90223c00bdf732595b3fbc7230cc87',parents:['73c67cdc7b777e96825bb59240ca8cf337657bd4'],definitionChanges:['.github/workflows/manager-hero-spacing.yml', 'scripts/manager-spacing-runtime.mjs', 'test/manager-spacing-runtime.test.mjs', 'scripts/hero-freshness.mjs', 'scripts/manager-nav-current/color-phone.mjs', 'scripts/manager-nav-current/manager-spacing.mjs', 'scripts/manager-nav-current/manager-selector.mjs']},
 historical:POLICY.historical,qualification:MOBILE_MANAGER_IMPORT_POLICY.qualification,
 manifest:POLICY.manifest,requireMerge:true,
});
export const MOBILE_MANAGER_DASHBOARD_PARITY_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:588,branch:'codex/mobile-manager-dashboard-parity',
 base:{commit:'b1df6ecae1cc8019eb233c3317de6ba11dd0c4d7',tree:'ecc2d2d5e15243439937ae84645a0220763fe2d5'},
 current:{commit:'ef5c5d550aeb479c842eaf157ff6b88f2b3f7d0c',tree:'fe127583b102e822be7cf0e6f0a482ac1caff90b',parents:['f1e77412aaaa080b0dbc39bc5268d3e84e7677f2'],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/hero-freshness.mjs", "docs/in-flight.md"]},
 historical:POLICY.historical,
 qualification:MOBILE_MANAGER_IMPORT_POLICY.qualification,
 workLogBlob:'208a859f9368c6ddd0ec7eafd47a909630b1b56a',
 manifest:POLICY.manifest,requireMerge:true,
});
export const MANAGER_GOAL_ROLLOVER_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:604,branch:'codex/manager-goal-month-rollover',
 base:{commit:'2ad34cfa4c5b87bad953a7c52968b015c33f0772',tree:'4e2d4a92507eb2a0d9c99ab84a950e116d4ceac1'},
 current:{commit:'568d272af3044f2a8539572bc9ae1c16c388339d',tree:'6205f1aa8c2bb6bb81514b458fdbf5e6d0c21485',parents:['c3259872231f3216736c09395a03243380e845f5','2ad34cfa4c5b87bad953a7c52968b015c33f0772'],definitionChanges:[".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/hero-freshness.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-nav-current/manager-selector.mjs"]},
 historical:POLICY.historical,qualification:MOBILE_MANAGER_DASHBOARD_PARITY_POLICY.qualification,
 workLogBlob:'9bf35b262087c08567d40ea8e4a454e615456c8a',
 manifest:POLICY.manifest,requireMerge:true,
});
export const MANAGER_RECAP_PRINT_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:606,branch:'codex/manager-recap-print-month',
 base:{commit:'5b8c45e848b3a7ec23ef61670886c13b02eaad9b',tree:'eaec204afff3678518ba72d31f2d3cd54fc508b5'},
 current:{commit:'8ac967c34d7262e95504152f600ceaf6f69280a4',tree:'3e1e48869d55098d53e140cbaf3f3f87aaf60b91',parents:['5b8c45e848b3a7ec23ef61670886c13b02eaad9b'],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/hero-freshness.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-nav-current/manager-selector.mjs","docs/in-flight.md"]},
 historical:POLICY.historical,qualification:MANAGER_GOAL_ROLLOVER_POLICY.qualification,
 workLogBlob:'5ee4951be32b7fe00ce59bdd7cbe885156c0e568',
 manifest:POLICY.manifest,requireMerge:true,
});
export const MANAGER_ROCKED_ICON_POLICY=Object.freeze({
 repository:POLICY.repository,pullRequest:616,branch:'codex/manager-rocked-icon-parity',
 base:{commit:'92cf6e69d09e84953ed43844433dcfbe3940827c',tree:'e9106249779a67b9679106a93f18f15994904526'},
 current:{commit:'7eb514dae1ae55eb5f3e866ac766ade1a4f0910f',tree:'dbb4969f4e7e354693a733266105ed1eb8dcdc02',parents:['6aec828221e651e6f4570f5c242d2e06d5537390','92cf6e69d09e84953ed43844433dcfbe3940827c'],definitionChanges:[".github/workflows/manager-spacing.yml",".github/workflows/manager-hero-spacing.yml","scripts/manager-spacing-runtime.mjs","test/manager-spacing-runtime.test.mjs","scripts/hero-freshness.mjs","scripts/manager-nav-current/color-phone.mjs","scripts/manager-nav-current/manager-spacing.mjs","scripts/manager-nav-current/manager-selector.mjs"]},
 historical:POLICY.historical,qualification:MANAGER_RECAP_PRINT_POLICY.qualification,
 workLogBlob:'5c7881ca89bad8c514b2f7032364ad8f0f9a9e12',
 manifest:POLICY.manifest,requireMerge:true,
});
export const MANAGER_VIDEO_RATES_POLICY = Object.freeze({
 repository:POLICY.repository,pullRequest:629,branch:'codex/manager-video-store-rates',
 base:{commit:'78745b37fd55b659e4c8bc5f023fa2f6211b88f5',tree:'f45c207f7671f7d2b76c024e5a7f3b6792b77a88'},
 eventBaseSnapshot:{commit:'8d444f0031a156ae0dcc40d25ec560ae6b227120',tree:'62b590311719392b4f2ca00e717ae9929a054f09',
  reviewedBaseParents:['ef9781e05b19c6393b8f0e382271de4bf5880d2f','83d65c0e8759d57a38121a79955d0006471da07e']},
 current:{commit:'fcad5d166fd5f5be7cc4ab6905c4d7bcdc37e415',tree:'80d4155c9ae4e08c2606cdd1ee875aa76b1ddbc9',parents:['30c756869bc158ec5925f1b4d79e159a3bd49f17','78745b37fd55b659e4c8bc5f023fa2f6211b88f5'],definitionChanges:[".github/workflows/manager-hero-spacing.yml", "scripts/hero-freshness.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs"]},
 historical:POLICY.historical,qualification:MANAGER_ROCKED_ICON_POLICY.qualification,
 manifest:POLICY.manifest,requireMerge:true,
});
export const MANAGER_VIDEO_QUIET_RINGS_POLICY = Object.freeze({
 repository:POLICY.repository,pullRequest:647,branch:'codex/manager-video-quiet-rings',
 base:{commit:'0c8536411765b7950c68a61976407d9d01967e94',tree:'bce0c9e21da0f0e0c0b328ac1504e4c35699339b'},
 current:{commit:'fc0416c6f15061462273cb1751fc4a0af9c6d0f0',tree:'f476b976785cb446ff5bee79729a12c498f5ef7d',parents:['67198f9784cd4abe47f16e2fd11fe150f0e7966f'],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/hero-freshness.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs"]},
 historical:MANAGER_VIDEO_RATES_POLICY.historical,qualification:MANAGER_VIDEO_RATES_POLICY.qualification,
 manifest:MANAGER_VIDEO_RATES_POLICY.manifest,requireMerge:true,
});
export const MANAGER_INDEPENDENT_VIDEO_ROWS_POLICY = Object.freeze({
 repository:POLICY.repository,pullRequest:654,branch:'codex/manager-independent-video-rows',
 base:{commit:'534669b850b564d75efb3586ec3beea50b9a1811',tree:'e9ec28e6db4f342b9a1dcfee36540261c73b5273'},
 current:{commit:'aff5f1b3d33ac5ace45df822c789ef1a5aa3a4bb',tree:'96534cc84328325573246b80fab3feda35480a24',parents:['534669b850b564d75efb3586ec3beea50b9a1811'],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/hero-freshness.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs"]},
 historical:MANAGER_VIDEO_RATES_POLICY.historical,qualification:MANAGER_VIDEO_RATES_POLICY.qualification,
 manifest:MANAGER_VIDEO_RATES_POLICY.manifest,requireMerge:true,
});
export const SHARED_SALES_BADGES_POLICY = Object.freeze({
 repository:POLICY.repository,pullRequest:669,branch:'codex/shared-sales-badges-default-off',
 base:{commit:'c614f653c3dbd498876ad99bc79701008bbdc9fa',tree:'5df5704e04840d4b202745b7cb441b107f0ae6bb'},
 eventBaseSnapshot:{commit:'93a8262e51c157acb9b0ad69f9cd63b1a4a19b13',tree:'ae2ec8c23df789007a1a15b5dcb73eb5daa83c16',reviewedBaseParents:['93a8262e51c157acb9b0ad69f9cd63b1a4a19b13', 'cf8df6d39f550f8b3e927976a6abbc7bc28cdca2']},
 current:{commit:'f8d0a8cc7c6f88d1e26f5db67df716843046a49d',tree:'9ce69b00f748ef78f66a9edc6835fd1379f57cea',parents:['7c99c42a972ea18f040e786a43265ff68cf09812','c614f653c3dbd498876ad99bc79701008bbdc9fa'],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/hero-freshness.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs"]},
 historical:MANAGER_VIDEO_RATES_POLICY.historical,qualification:MANAGER_VIDEO_RATES_POLICY.qualification,
 manifest:MANAGER_VIDEO_RATES_POLICY.manifest,requireMerge:true,
});
export function policyForPullRequest(number){
 if(number===669)return SHARED_SALES_BADGES_POLICY;
 if(number===654)return MANAGER_INDEPENDENT_VIDEO_ROWS_POLICY;
 if(number===647)return MANAGER_VIDEO_QUIET_RINGS_POLICY;
 if(number===629)return MANAGER_VIDEO_RATES_POLICY;
 if(number===616)return MANAGER_ROCKED_ICON_POLICY;
 if(number===606)return MANAGER_RECAP_PRINT_POLICY;
 if(number===604)return MANAGER_GOAL_ROLLOVER_POLICY;
 if(number===SCHEDULER_PUBLISH_SPACING_POLICY.pullRequest)return SCHEDULER_PUBLISH_SPACING_POLICY;
 if(number===588)return MOBILE_MANAGER_DASHBOARD_PARITY_POLICY;
 if(number===MOBILE_MANAGER_TARGETS_POLICY.pullRequest)return MOBILE_MANAGER_TARGETS_POLICY;
 if(number===MOBILE_MANAGER_COACH_POLICY.pullRequest)return MOBILE_MANAGER_COACH_POLICY;
 if(number===MOBILE_MANAGER_IMPORT_POLICY.pullRequest)return MOBILE_MANAGER_IMPORT_POLICY;
 if(number===MOBILE_MANAGER_PEOPLE_POLICY.pullRequest)return MOBILE_MANAGER_PEOPLE_POLICY;
 if(number===MOBILE_MANAGER_DASHBOARD_HERO_POLICY.pullRequest)return MOBILE_MANAGER_DASHBOARD_HERO_POLICY;
 if(number===MOBILE_MANAGER_ASSOCIATE_CARD_POLICY.pullRequest)return MOBILE_MANAGER_ASSOCIATE_CARD_POLICY;
 if(number===MOBILE_MANAGER_PILL_DOCK_POLICY.pullRequest)return MOBILE_MANAGER_PILL_DOCK_POLICY;
 if(number===MOBILE_MANAGER_ROOMS_PARITY_POLICY.pullRequest)return MOBILE_MANAGER_ROOMS_PARITY_POLICY;
 if(number===MOBILE_MANAGER_ROOMS_POLICY.pullRequest)return MOBILE_MANAGER_ROOMS_POLICY;
 if(number===MOBILE_DAILY_SUMMARY_POLICY.pullRequest)return MOBILE_DAILY_SUMMARY_POLICY;
 if(number===MOBILE_DAILY_ROWS_POLICY.pullRequest)return MOBILE_DAILY_ROWS_POLICY;
 if(number===MOBILE_DAILY_REPORT_POLICY.pullRequest)return MOBILE_DAILY_REPORT_POLICY;
 if(number===MONTH_END_RECAP_PRINT_POLICY.pullRequest)return MONTH_END_RECAP_PRINT_POLICY;
 if(number===HERO_FRESHNESS_POLICY.pullRequest)return HERO_FRESHNESS_POLICY;
 if(number===MONTH_END_RECAP_COPY_POLICY.pullRequest)return MONTH_END_RECAP_COPY_POLICY;
 if(number===SAGE_FONT_PAIR_POLICY.pullRequest)return SAGE_FONT_PAIR_POLICY;
 if(number===STORE_ROOM_VISIBILITY_POLICY.pullRequest)return STORE_ROOM_VISIBILITY_POLICY;
 if(number===POLICY.pullRequest)return POLICY;
 if(number===PARITY_POLICY.pullRequest)return PARITY_POLICY;
 if(number===SERVICE_TOTALS_POLICY.pullRequest)return SERVICE_TOTALS_POLICY;
 if(number===PEOPLE_SERVICE_POLICY.pullRequest)return PEOPLE_SERVICE_POLICY;
 if(number===MOTION_KIT_POLICY.pullRequest)return MOTION_KIT_POLICY;
 if(number===MANAGER_PAGES_POLICY.pullRequest)return MANAGER_PAGES_POLICY;
 if(number===STORE_HERO_LAYOUT_POLICY.pullRequest)return STORE_HERO_LAYOUT_POLICY;
 if(number===PEOPLE_SCHEDULER_COPY_POLICY.pullRequest)return PEOPLE_SCHEDULER_COPY_POLICY;
 if(number===DUET_COPY_POLICY.pullRequest)return DUET_COPY_POLICY;
 if(number===DUET_STORE_CARD_POLICY.pullRequest)return DUET_STORE_CARD_POLICY;
 if(number===ROOMS_HINT_POLICY.pullRequest)return ROOMS_HINT_POLICY;
 throw new Error('unqualified pull request');
}
const roots=new Set(['.claude','api','download','fixtures','infra','native','public','scripts','src','supabase','test','workers']);
const flags=['VITE_SCHEDULER_CALENDAR','VITE_SCHEDULER_DRAFT_LOCAL','VITE_SCHEDULER_DRAFT_PILOT','SCHEDULER_DRAFT_PILOT_ENABLED'];
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:32*1024*1024}).trim();
const file=(root,name)=>{const p=resolve(root,name);assert.ok(lstatSync(p).isFile()&&!lstatSync(p).isSymbolicLink(),'regular input: '+name);return readFileSync(p);};

export function validateEvent(event,env,policy=POLICY){
 assert.equal(env.GITHUB_EVENT_NAME,'pull_request','pull request only');assert.equal(env.GITHUB_REPOSITORY,policy.repository,'repository');
 assert.equal(event.repository?.full_name,policy.repository,'event repository');assert.equal(event.number,policy.pullRequest,'qualified pull request');
 const pr=event.pull_request;assert.equal(pr?.head?.repo?.full_name,policy.repository,'same repository head');assert.equal(pr?.base?.repo?.full_name,policy.repository,'same repository base');
 assert.equal(pr?.head?.ref,policy.branch,'qualified branch');assert.equal(pr?.base?.ref,'main','main target');
 assert.ok(pr?.base?.sha===policy.base.commit||Boolean(policy.eventBaseSnapshot&&pr?.base?.sha===policy.eventBaseSnapshot.commit),'exact reviewed base or pinned PR event snapshot');
 assert.match(pr?.head?.sha||'',/^[0-9a-f]{40}$/,'full head identity');
 for(const name of flags)assert.equal(env[name],'0','scheduler remains OFF: '+name);
 assert.equal(env.VITE_SUPABASE_URL,'http://127.0.0.1:5433','synthetic SDK endpoint');assert.equal(env.VITE_SUPABASE_ANON_KEY,'mock-anon-key','synthetic SDK key');return pr;
}
export function runtimeFor(name,policy=POLICY){assert.ok(name==='historical'||name==='current','explicit runtime case');return policy[name];}

function entries(root,commit){return git(root,'ls-tree','-rz',commit).split('\0').filter(Boolean).map(row=>{const i=row.indexOf('\t');return {path:row.slice(i+1),entry:row.slice(0,i)};});}
function verifyPreservedQualification(root,commit,policy){
 const committed=entries(root,commit);
 for(const name of new Set([...QUALIFICATION,...CURRENT_QUALIFICATION])){
  if(policy.qualification.includes(name))continue;
  const row=committed.find(row=>row.path===name);
  if(!row){assert.equal(existsSync(resolve(root,name)),false,'no extra historical qualification file: '+name);continue;}
  assert.match(row.entry,/^100644 blob [0-9a-f]{40}$/,'regular preserved qualification file');
  assert.ok(file(root,name).equals(execFileSync('git',['-C',root,'show',commit+':'+name])),'preserved qualification checkout bytes: '+name);
 }
}
function verifyDefinition(root,pr,policy){
 assert.equal(git(root,'rev-parse','HEAD'),pr.head.sha,'definition checkout');
 assert.equal(git(root,'rev-parse',policy.current.commit+'^{tree}'),policy.current.tree,'immutable hero source tree');
 assert.equal(git(root,'rev-parse',policy.base.commit+'^{tree}'),policy.base.tree,'immutable base tree');
 if(policy.current.parents)assert.deepEqual(git(root,'show','-s','--format=%P',policy.current.commit).split(' '),policy.current.parents,'exact source anchor parents');
 if(pr.base.sha!==policy.base.commit){
  assert.equal(git(root,'rev-parse',pr.base.sha+'^{tree}'),policy.eventBaseSnapshot.tree,'immutable PR event snapshot tree');
  const baseParents=git(root,'show','-s','--format=%P',policy.base.commit).split(' ');
  const reviewedParents=policy.eventBaseSnapshot.reviewedBaseParents;
  if(reviewedParents){
   assert.deepEqual(baseParents,reviewedParents,'exact reviewed parents of the current base');
   git(root,'merge-base','--is-ancestor',pr.base.sha,policy.base.commit);
  }else assert.deepEqual(baseParents,[pr.base.sha],'pinned snapshot is the exact parent of the current base');
 }
 git(root,'merge-base','--is-ancestor',policy.base.commit,policy.current.commit);git(root,'merge-base','--is-ancestor',policy.current.commit,pr.head.sha);
 const changed=git(root,'diff','--name-only',policy.current.commit,pr.head.sha).split('\n').filter(Boolean).sort();
 assert.deepEqual(changed,[...(policy.current.definitionChanges??policy.qualification)].sort(),'qualification changes only');
 const source=entries(root,policy.current.commit),head=entries(root,pr.head.sha),q=new Set(policy.qualification);
 if(policy.workLogBlob)assert.equal(head.find(r=>r.path==='docs/in-flight.md')?.entry,'100644 blob '+policy.workLogBlob,'exact reviewed release work-log row');
 assert.deepEqual(head.filter(r=>!q.has(r.path)),source.filter(r=>!q.has(r.path)),'all non-qualification paths, modes and blobs remain frozen');
 for(const name of policy.qualification){const row=head.find(r=>r.path===name);assert.ok(row&&/^100644 blob [0-9a-f]{40}$/.test(row.entry),'regular qualification file: '+name);assert.ok(file(root,name).equals(execFileSync('git',['-C',root,'show',pr.head.sha+':'+name])),'checkout qualification bytes: '+name);}
 assert.equal(sha(file(root,policy.manifest.path)),policy.manifest.sha256,'historical manifest remains unchanged');
}
function actualInputs(root,omitted){
 const found=[];
 function walk(name){if(omitted.has(name))return;const stat=lstatSync(resolve(root,name));assert.ok(!stat.isSymbolicLink(),'no source symlink: '+name);if(stat.isDirectory()){for(const child of readdirSync(resolve(root,name)).sort())walk(name+'/'+child);}else found.push(name);}
 for(const name of readdirSync(root).sort()){
  if(name==='.env.local'){assert.equal(file(root,name).toString(),'VITE_SUPABASE_URL=http://127.0.0.1:5433\nVITE_SUPABASE_ANON_KEY=mock-anon-key\n','only the existing synthetic build fixture');continue;}
  assert.ok(!name.startsWith('.env')&&name!=='.npmrc','no unreviewed build configuration: '+name);
  if(roots.has(name))walk(name);else if(name!=='.git'&&lstatSync(resolve(root,name)).isFile()&&!name.toLowerCase().endsWith('.md')&&!omitted.has(name))found.push(name);
 }return found.sort();
}
export function verifyInputFiles(root,records,policy=POLICY){
 const omit=new Set([...QUALIFICATION,...CURRENT_QUALIFICATION,...policy.qualification]);
 assert.deepEqual(actualInputs(root,omit),records.map(r=>r.path).filter(p=>!omit.has(p)).sort(),'complete consumed source inventory');
 for(const row of records){if(omit.has(row.path))continue;const bytes=file(root,row.path);assert.equal((lstatSync(resolve(root,row.path)).mode&0o111)?'100755':'100644',row.mode,'input mode: '+row.path);assert.equal(bytes.length,row.bytes,'input size: '+row.path);assert.equal(sha(bytes),row.sha256,'input hash: '+row.path);}
}
export function verifyRouted({runtimeRoot,definitionRoot,eventRoot,event,env,caseName},policy=POLICY){
 const pr=validateEvent(event,env,policy),runtime=runtimeFor(caseName,policy);verifyDefinition(definitionRoot,pr,policy);
 const eventCommit=git(eventRoot,'rev-parse','HEAD');assert.equal(eventCommit,env.GITHUB_SHA,'actual event checkout');
 if(eventCommit===pr.head.sha){assert.ok(!policy.requireMerge,'this route requires an exact merge checkout');assert.equal(pr.base.sha,policy.base.commit,'stale event snapshot requires an exact current-base merge checkout');assert.ok(['refs/pull/'+policy.pullRequest+'/head','refs/heads/'+policy.branch].includes(env.GITHUB_REF),'head event ref');}
 else{assert.equal(env.GITHUB_REF,'refs/pull/'+policy.pullRequest+'/merge','merge event ref');assert.deepEqual(git(eventRoot,'show','-s','--format=%P','HEAD').split(' '),[policy.base.commit,pr.head.sha],'exact merge parents');}
 assert.equal(git(eventRoot,'rev-parse','HEAD^{tree}'),git(definitionRoot,'rev-parse','HEAD^{tree}'),'event introduces no source drift');
 assert.equal(git(runtimeRoot,'rev-parse','HEAD'),runtime.commit,'served runtime commit');assert.equal(git(runtimeRoot,'rev-parse','HEAD^{tree}'),runtime.tree,'served runtime tree');
 const records=sourceRecords(runtimeRoot,runtime.commit),definitionRecords=sourceRecords(definitionRoot,policy.current.commit);
 verifyPreservedQualification(runtimeRoot,runtime.commit,policy);verifyPreservedQualification(definitionRoot,policy.current.commit,policy);
 verifyInputFiles(runtimeRoot,records,policy);verifyInputFiles(definitionRoot,definitionRecords,policy);
 if(caseName==='historical')execFileSync('sha256sum',['--check',resolve(definitionRoot,policy.manifest.path)],{cwd:runtimeRoot});
 return{caseName:caseName==='historical'?'historical-search':'current-hero',runtimeCommit:runtime.commit,runtimeTree:runtime.tree,definitionCommit:pr.head.sha,definitionTree:git(definitionRoot,'rev-parse','HEAD^{tree}'),heroSource:policy.current.commit,heroSourceTree:policy.current.tree,baseRef:pr.base.ref,baseCommit:policy.base.commit,baseTree:policy.base.tree,eventBaseCommit:pr.base.sha,eventBaseTree:pr.base.sha===policy.base.commit?policy.base.tree:policy.eventBaseSnapshot.tree,eventBaseKind:pr.base.sha===policy.base.commit?'current-base':'pinned-pr-snapshot',eventCommit,eventTree:git(eventRoot,'rev-parse','HEAD^{tree}'),consumedFiles:records.length,flags:Object.fromEntries(flags.map(k=>[k,'0'])),historicalManifestSha256:policy.manifest.sha256};
}
function dependencies(root){const p=JSON.parse(file(root,'package.json')),lock=JSON.parse(file(root,'package-lock.json')),result={};for(const name of [...Object.keys(p.dependencies||{}),...Object.keys(p.devDependencies||{})]){const actual=JSON.parse(readFileSync(resolve(root,'node_modules',name,'package.json'))).version;assert.equal(actual,lock.packages['node_modules/'+name].version,'locked installed dependency: '+name);result[name]=actual;}assert.equal(JSON.parse(readFileSync(resolve(root,'node_modules/playwright/package.json'))).version,'1.63.0','exact browser driver');return result;}
function buildFiles(root){
 const rows=[];function walk(name){for(const child of readdirSync(resolve(root,name)).sort()){const p=name+'/'+child,stat=lstatSync(resolve(root,p));assert.ok(!stat.isSymbolicLink(),'regular build output');if(stat.isDirectory())walk(p);else{assert.ok(stat.isFile());const bytes=readFileSync(resolve(root,p));rows.push({path:p.slice(5),bytes:bytes.length,sha256:sha(bytes)});}}}walk('dist');return rows;
}
export function sealBuild(root,evidence){
 const outputs=buildFiles(root);assert.ok(outputs.length>0,'nonempty build');return {runtimeCommit:evidence.runtimeCommit,runtimeTree:evidence.runtimeTree,flags:evidence.flags,command:'npm run build',outputs};
}
export function verifyBuild(root,sealed,evidence){
 assert.equal(sealed.runtimeCommit,evidence.runtimeCommit,'build runtime commit');assert.equal(sealed.runtimeTree,evidence.runtimeTree,'build runtime tree');assert.deepEqual(sealed.flags,evidence.flags,'build flags');assert.deepEqual(buildFiles(root),sealed.outputs,'sealed build bytes and inventory');
}
export async function verifyServedBuild(sealed,request=fetch){
 for(const row of sealed.outputs){assert.ok(!row.path.startsWith('/')&&!row.path.split('/').includes('..'),'safe build path');const response=await request('http://127.0.0.1:5178/'+row.path);assert.equal(response.status,200,'served output: '+row.path);const bytes=Buffer.from(await response.arrayBuffer());assert.equal(bytes.length,row.bytes,'served size: '+row.path);assert.equal(sha(bytes),row.sha256,'served hash: '+row.path);}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const stage=process.argv[2];assert.ok(['before-install','after-install','after-build','before-measure','post-measure'].includes(stage),'explicit verification stage');
 const runtimeRoot=process.cwd(),definitionRoot=resolve(runtimeRoot,'../spacing-definition'),eventRoot=resolve(runtimeRoot,'../spacing-event');
 const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH));
 const evidence=verifyRouted({runtimeRoot,definitionRoot,eventRoot,event,env:process.env,caseName:process.env.SPACING_RUNTIME_CASE},policyForPullRequest(event.number));
 evidence.stage=stage;evidence.baselines=verifyBaselines(runtimeRoot);if(stage!=='before-install')evidence.dependencies=dependencies(runtimeRoot);
 const buildFile=resolve(runtimeRoot,'manager-runtime-qualification/build-inputs.json');
 if(stage==='after-build'){mkdirSync('manager-runtime-qualification',{recursive:true});writeFileSync(buildFile,JSON.stringify(sealBuild(runtimeRoot,evidence),null,2)+'\n');}
 if(stage==='before-measure'||stage==='post-measure'){const sealed=JSON.parse(readFileSync(buildFile));verifyBuild(runtimeRoot,sealed,evidence);if(stage==='before-measure')await verifyServedBuild(sealed);evidence.buildOutputs=sealed.outputs.length;evidence.buildManifestSha256=sha(readFileSync(buildFile));}
 mkdirSync('manager-runtime-qualification',{recursive:true});writeFileSync('manager-runtime-qualification/'+stage+'.json',JSON.stringify(evidence,null,2)+'\n');
 if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'runtime_sha='+evidence.runtimeCommit+'\ncase_name='+evidence.caseName+'\n');console.log(JSON.stringify(evidence));
}
