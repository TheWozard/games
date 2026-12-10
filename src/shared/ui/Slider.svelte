<!--
  A number picked along a range, in a dialog like New Game's: a `.pick-title` heading with the value
  beside it, the slider, and what each end means beneath (base.css .range). For a setting with too
  many steps for a row of Choices (Orbs' shots per row). Like a Choice, it only selects: nothing
  starts until Play.
-->
<script lang="ts">
  let {
    title,
    value = $bindable(),
    min,
    max,
    step = 1,
    format = String,
    ends,
    oninput,
  }: {
    /** What each end means, under it ("fewer", "more"); the formatted min and max if left out. */
    ends?: [string, string];
    /** How the value shows beside the heading (and at the ends, if `ends` is left out). */
    format?: (n: number) => string;
    max: number;
    min: number;
    oninput?: (n: number) => void;
    step?: number;
    title: string;
    value: number;
  } = $props();

  // How far along the track the value is, for the filled part of it.
  const fill = $derived(((value - min) / (max - min)) * 100);
</script>

<div class="range">
  <h3 class="pick-title">{title}<span class="pick-count">{format(value)}</span></h3>
  <input
    style:--fill="{fill}%"
    aria-label={title}
    aria-valuetext={format(value)}
    {max}
    {min}
    oninput={() => oninput?.(value)}
    {step}
    type="range"
    bind:value
  />
  <div class="range-ends" aria-hidden="true">
    <span>{ends?.[0] ?? format(min)}</span><span>{ends?.[1] ?? format(max)}</span>
  </div>
</div>
