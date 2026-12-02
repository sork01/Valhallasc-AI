// The six festival bosses (Grinch, Bloomwarden, Hollow Rider, Starfire Rocketeer, Birchcrown Guardian, Briarheart) are pinned
// SpriteMaker sheets in their own banks. Control: MUTATE_SHEET=christmas_grinch.png must fail.
require('./lib/spritemaker-art.cjs')(['christmas', 'easter', 'halloween', 'newyear', 'solstice', 'valentines'], ['grinch', 'bloomwarden', 'hollow_rider', 'starrocketeer', 'birchcrown', 'briarheart'])
  .catch(e => { console.error(e); process.exitCode = 1; });
