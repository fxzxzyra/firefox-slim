// |jit-test| slow; allow-overrecursed; allow-unhandlable-oom

enableTrackAllocations();
function a() {
    a();
}
new a;
