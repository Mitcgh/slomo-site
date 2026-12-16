/* Where in a clip the touches happened, used by the home page, replay pages and Zone pages. */
/* For each quarter of a second of the clip it adds up how long the clip was slowed there and how many times */
/* someone ran back to it. No touch positions on the screen, and nothing that says who is watching. */
function touchMoments() {
  var STEP = 0.25, MOST = 480;
  var slow = {}, back = {}, wasBack = false;
  function at(pos) { var b = Math.floor(pos / STEP); return isFinite(b) && b >= 0 ? b : -1; }
  function reset() { slow = {}; back = {}; wasBack = false; }
  return {
    /* Called on every frame with the time since the last one, the place in the clip (seconds) and the speed. */
    /* Slowed means running forward below full speed, the same rule the page uses for its own total. */
    tick: function (dt, pos, speed) {
      var b = at(pos), goingBack = speed < 0;
      // A rewind that has just ended: this is the place it ran back to.
      if (wasBack && !goingBack && b >= 0) back[b] = (back[b] || 0) + 1;
      wasBack = goingBack;
      if (b >= 0 && speed > 0 && speed < 0.98) slow[b] = (slow[b] || 0) + dt;
    },
    /* A jump back has just landed at this place in the clip. */
    jump: function (pos) { var b = at(pos); if (b >= 0) back[b] = (back[b] || 0) + 1; },
    /* The list to send with the viewing, as [quarter second, ms slowed there, times run back to it], and a */
    /* fresh start. seconds is the clip's length if known. slowMs and backs are the viewing's own totals: the */
    /* list never claims more than they do, and if it would, nothing is sent. */
    take: function (seconds, slowMs, backs) {
      var last = seconds > 0 && isFinite(seconds) ? Math.max(0, Math.ceil(seconds / STEP) - 1) : Infinity;
      var by = {}, key, b;
      for (key in slow) { b = Math.min(+key, last); by[b] = by[b] || [b, 0, 0]; by[b][1] += slow[key]; }
      for (key in back) { b = Math.min(+key, last); by[b] = by[b] || [b, 0, 0]; by[b][2] += back[key]; }
      reset();
      var list = [], slowSum = 0, backSum = 0;
      for (key in by) {
        var m = [by[key][0], Math.floor(by[key][1] * 1000), by[key][2]];
        if (m[1] > 0 || m[2] > 0) list.push(m);
      }
      // A very long clip touched all over: the places touched most are kept.
      if (list.length > MOST) list = list.sort(function (x, y) { return (y[1] + y[2] * 1000) - (x[1] + x[2] * 1000); }).slice(0, MOST);
      list.sort(function (x, y) { return x[0] - y[0]; });
      list.forEach(function (m) { slowSum += m[1]; backSum += m[2]; });
      return slowSum > slowMs || backSum > backs ? [] : list;
    },
    reset: reset
  };
}
if (typeof module !== 'undefined') module.exports = touchMoments;
