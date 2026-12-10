(function(root){
"use strict";
// Tolerate only small numerical noise around an actual balance solution.
// Never hide a nonzero haul quantity for a grade the user set.
function isBalanced(r){
  return !r.params.pond && Math.abs(r.netCY) < (r.params.mode === "balance" ? .05 : 1e-8);
}
function scenarios(engine, grid, pad, base, inches){
  if(!base?.ok || base.params.pond || !Number.isInteger(inches) || inches<1 || inches>24) return [];
  const at = change => engine.run(grid, pad, {...base.params, mode:"elev", target:base.finishAtCenter + change/12});
  return [{name:"Lower", result:at(-inches)}, {name:"Base",result:base}, {name:"Higher",result:at(inches)}];
}
const api={isBalanced,scenarios};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.GradeCompare=api;
})(typeof window==="undefined"?globalThis:window);
