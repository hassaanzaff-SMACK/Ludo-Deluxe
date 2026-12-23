# Descent

An interactive site about machine learning and deep learning. Open `index.html`; there is no build step and no network dependency.

The Ludo game lives in `ludo/`. Old invite links to the home page (`#join-CODE`) are redirected there.

- `js/shapes.js`: the particle formations and the shared loss surface
- `js/stage.js`: WebGL particle system, morphing, light trails, bloom, adaptive quality
- `js/main.js`: scroll choreography, colours and camera for each section (the `stops` array)
- `js/playground.js`: the neural network that trains in the page
- `js/landscape.js`: the optimiser race on the terrain
- `js/attention.js`: the attention explorer
- `vendor/`: Three.js 0.160, GSAP 3.13 with ScrollTrigger and SplitText, Lenis 1.3
- `fonts/`: Mona Sans and STIX Two Text (SIL Open Font License)
