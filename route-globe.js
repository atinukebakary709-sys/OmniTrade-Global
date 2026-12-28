(() => {
  const panel = document.querySelector(".route-panel");
  if (!panel) return;

  const stage = panel.querySelector(".globe-stage");
  const globeHost = panel.querySelector(".globe-webgl");
  const fallback = panel.querySelector(".globe-fallback");
  const tooltip = panel.querySelector("[data-globe-tooltip]");
  const hubButtons = Array.from(panel.querySelectorAll("[data-globe-hub]"));
  if (!stage || !globeHost || !fallback || !tooltip) return;

  const hubs = [
    { id: "china", name: "Chine", shortName: "Guangzhou", label: "Guangzhou, Chine → Cotonou, Bénin", lat: 23.13, lng: 113.26, color: "#10b981" },
    { id: "dubai", name: "Dubaï", shortName: "Dubaï", label: "Dubaï, Émirats arabes unis → Cotonou, Bénin", lat: 25.2, lng: 55.27, color: "#6ee7c4" },
    { id: "turkey", name: "Turquie", shortName: "Istanbul", label: "Istanbul, Turquie → Cotonou, Bénin", lat: 41.01, lng: 28.98, color: "#b7f4df" },
    { id: "cotonou", name: "Cotonou", shortName: "Cotonou", label: "Cotonou, Bénin — arrivée des trois corridors", lat: 6.37, lng: 2.43, color: "#d7fff1" }
  ];
  const destination = hubs[3];
  const routes = hubs.slice(0, 3).map((hub, index) => ({
    startLat: hub.lat,
    startLng: hub.lng,
    endLat: destination.lat,
    endLng: destination.lng,
    color: hub.color,
    phase: index * 0.28
  }));
  const africanCountryIds = new Set([
    "012", "024", "072", "108", "120", "132", "140", "148", "174", "178",
    "180", "204", "226", "231", "232", "262", "266", "270", "288",
    "324", "384", "404", "426", "430", "434", "450", "454", "466", "478",
    "480", "504", "508", "516", "562", "566", "624", "638", "646", "678",
    "686", "690", "694", "706", "710", "716", "728", "729", "732", "748",
    "768", "788", "800", "818", "834", "854", "894"
  ]);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let globe = null;
  let loading = false;
  let failed = false;
  let selectedHub = null;
  let hoveredHub = null;
  let resizeObserver = null;
  let cameraTransitionTimer = null;
  let isFocusingHub = false;

  function countryId(feature) {
    return String(feature.id || "").padStart(3, "0");
  }

  function countryColor(feature) {
    const id = countryId(feature);
    if (id === "204") return "#37d6a0";
    if (id === "156") return "#0d9488";
    if (id === "784") return "#6ee7c4";
    if (id === "792") return "#10b981";
    return africanCountryIds.has(id) ? "#176b61" : "#24465a";
  }

  function countryAltitude(feature) {
    const id = countryId(feature);
    return id === "204" || id === "156" || id === "784" || id === "792"
      ? 0.018
      : africanCountryIds.has(id) ? 0.012 : 0.004;
  }

  function updateGlobeSelection() {
    if (!globe) return;
    const activeId = hoveredHub || selectedHub;
    const activeHub = hubs.find((hub) => hub.id === activeId);

    globe
      .pointColor((hub) => hub.id === activeId ? "#ffffff" : hub.color)
      .pointRadius((hub) => hub.id === selectedHub ? 1.35
        : hub.id === hoveredHub ? 0.82
          : hub.id === "cotonou" ? 0.48 : 0.36)
      .labelSize((hub) => hub.id === activeId ? 0.9 : hub.id === "cotonou" ? 0.62 : 0.46)
      .ringsData(activeHub ? [activeHub] : []);
  }

  function updateHubMessage() {
    const activeId = hoveredHub || selectedHub;
    const activeHub = hubs.find((hub) => hub.id === activeId);
    tooltip.textContent = activeHub
      ? activeHub.label
      : "Survolez un point du globe ou choisissez un corridor.";
    hubButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.globeHub === selectedHub));
    });
    panel.dataset.activeHub = activeId || "";
    updateGlobeSelection();
  }

  function selectHub(hub) {
    if (!hub) return;
    selectedHub = hub.id;
    updateHubMessage();
    focusHub(hub);
  }

  function focusHub(hub) {
    if (!globe) return;
    if (cameraTransitionTimer !== null) {
      window.clearTimeout(cameraTransitionTimer);
    }

    isFocusingHub = true;
    setGlobeMotion(false);
    globe.pointOfView({ lat: hub.lat, lng: hub.lng, altitude: 1.1 }, 1100);
    cameraTransitionTimer = window.setTimeout(() => {
      isFocusingHub = false;
      cameraTransitionTimer = null;
      setGlobeMotion(!panel.matches(":hover") && !selectedHub);
    }, 1150);
  }

  function setGlobeMotion(enabled) {
    if (!globe) return;
    const controls = globe.controls();
    const shouldMove = enabled && !reducedMotion.matches && !isFocusingHub && !selectedHub;
    if (controls) controls.autoRotate = shouldMove;
    globe.arcDashAnimateTime(shouldMove ? 2200 : 0);
  }

  function showFallback() {
    setGlobeMotion(false);
    globeHost.hidden = true;
    globeHost.style.visibility = "";
    fallback.hidden = false;
    panel.classList.remove("is-globe-live");
  }

  function showGlobe() {
    if (!globe || reducedMotion.matches) return;
    globeHost.hidden = false;
    globeHost.style.visibility = "";
    fallback.hidden = true;
    panel.classList.add("is-globe-live");
    setGlobeMotion(!panel.matches(":hover"));
  }

  function resizeGlobe() {
    if (!globe) return;
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    globe.width(bounds.width).height(bounds.height);
  }

  function createOceanTexture() {
    const texture = document.createElement("canvas");
    texture.width = 1440;
    texture.height = 720;
    const context = texture.getContext("2d");
    if (!context) throw new Error("Impossible de préparer la texture du globe.");

    const ocean = context.createLinearGradient(0, 0, 0, texture.height);
    ocean.addColorStop(0, "#16435a");
    ocean.addColorStop(0.5, "#0b2d43");
    ocean.addColorStop(1, "#081824");
    context.fillStyle = ocean;
    context.fillRect(0, 0, texture.width, texture.height);
    context.strokeStyle = "rgba(156,200,212,.13)";
    context.lineWidth = 1;
    for (let latitude = 1; latitude < 6; latitude += 1) {
      const y = texture.height * latitude / 6;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(texture.width, y);
      context.stroke();
    }
    for (let longitude = 1; longitude < 12; longitude += 1) {
      const x = texture.width * longitude / 12;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, texture.height);
      context.stroke();
    }
    return texture.toDataURL("image/png");
  }

  function handleGlobeError(error) {
    failed = true;
    showFallback();
    console.warn("Globe OmniTrade indisponible : affichage de la carte de secours.", error);
  }

  async function initializeGlobe() {
    if (reducedMotion.matches) {
      showFallback();
      return;
    }
    if (failed) {
      showFallback();
      return;
    }
    if (globe) {
      showGlobe();
      return;
    }
    if (loading) return;
    if (typeof window.Globe !== "function" || !window.topojson || typeof window.topojson.feature !== "function") {
      handleGlobeError(new Error("Les bibliothèques WebGL ou TopoJSON ne sont pas disponibles."));
      return;
    }

    loading = true;
    try {
      const response = await fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json");
      if (!response.ok) throw new Error("Impossible de charger les contours des pays.");
      const topology = await response.json();
      const countriesObject = topology.objects && topology.objects.countries;
      if (!countriesObject) throw new Error("Les données cartographiques sont incomplètes.");
      const countries = window.topojson.feature(topology, countriesObject).features;
      if (reducedMotion.matches) return;

      globeHost.hidden = false;
      globeHost.style.visibility = "hidden";
      const instance = new window.Globe(globeHost, {
        animateIn: false,
        waitForGlobeReady: true,
        rendererConfig: { alpha: true, antialias: true, powerPreference: "low-power" }
      });
      const webglCanvas = globeHost.querySelector("canvas");
      if (!webglCanvas) throw new Error("Le moteur WebGL n’a pas créé son canvas.");
      webglCanvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        handleGlobeError(new Error("Le contexte WebGL a été perdu."));
      });
      globe = instance;

      instance
        .backgroundColor("rgba(0,0,0,0)")
        .globeImageUrl(createOceanTexture())
        .showAtmosphere(true)
        .atmosphereColor("#0d9488")
        .atmosphereAltitude(0.12)
        .polygonsData(countries)
        .polygonCapColor(countryColor)
        .polygonSideColor(() => "rgba(8,24,36,.82)")
        .polygonStrokeColor((feature) => africanCountryIds.has(countryId(feature))
          ? "rgba(63,208,161,.62)"
          : "rgba(174,209,221,.28)")
        .polygonAltitude(countryAltitude)
        .arcsData(routes)
        .arcStartLat("startLat")
        .arcStartLng("startLng")
        .arcEndLat("endLat")
        .arcEndLng("endLng")
        .arcColor((route) => [route.color, "#d7fff1"])
        .arcAltitude(0.13)
        .arcStroke(0.55)
        .arcDashLength(0.28)
        .arcDashGap(0.72)
        .arcDashInitialGap((route) => route.phase)
        .arcDashAnimateTime(2200)
        .pointsData(hubs)
        .pointLat("lat")
        .pointLng("lng")
        .pointColor((hub) => hub.color)
        .pointAltitude((hub) => hub.id === "cotonou" ? 0.045 : 0.025)
        .pointRadius((hub) => hub.id === "cotonou" ? 0.48 : 0.36)
        .pointResolution(12)
        .pointLabel((hub) => hub.label)
        .ringsData([])
        .ringLat("lat")
        .ringLng("lng")
        .ringColor(() => "#d7fff1")
        .ringMaxRadius(5)
        .ringPropagationSpeed(1.8)
        .ringRepeatPeriod(1500)
        .onPointClick((hub) => selectHub(hub))
        .onPointHover((hub) => {
          hoveredHub = hub ? hub.id : null;
          updateHubMessage();
        })
        .labelsData(hubs)
        .labelLat("lat")
        .labelLng("lng")
        .labelText((hub) => hub.shortName)
        .labelSize((hub) => hub.id === "cotonou" ? 0.62 : 0.46)
        .labelColor(() => "#e7fff5")
        .labelDotRadius(0.22)
        .labelAltitude(0.035)
        .labelResolution(3)
        .labelIncludeDot(true)
        .onGlobeReady(() => {
          if (globe === instance && !reducedMotion.matches) {
            showGlobe();
            updateGlobeSelection();
            const activeHub = hubs.find((hub) => hub.id === selectedHub);
            if (activeHub) focusHub(activeHub);
          }
        });

      const controls = globe.controls();
      controls.autoRotateSpeed = 0.8;
      controls.enableRotate = true;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.enableZoom = false;
      globe.pointOfView({ lat: 19, lng: 48, altitude: 1.9 }, 0);

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(resizeGlobe);
        resizeObserver.observe(stage);
      } else {
        window.addEventListener("resize", resizeGlobe);
      }
      resizeGlobe();
    } catch (error) {
      handleGlobeError(error);
    } finally {
      loading = false;
    }
  }

  hubButtons.forEach((button) => {
    const id = button.dataset.globeHub;
    button.addEventListener("pointerenter", () => {
      hoveredHub = id;
      updateHubMessage();
    });
    button.addEventListener("pointerleave", () => {
      hoveredHub = null;
      updateHubMessage();
    });
    button.addEventListener("focus", () => {
      hoveredHub = id;
      updateHubMessage();
    });
    button.addEventListener("blur", () => {
      hoveredHub = null;
      updateHubMessage();
    });
    button.addEventListener("click", () => {
      selectHub(hubs.find((hub) => hub.id === id));
    });
  });

  panel.addEventListener("pointerenter", () => setGlobeMotion(false));
  panel.addEventListener("pointerleave", () => setGlobeMotion(true));

  const motionChanged = (event) => {
    if (event.matches) {
      showFallback();
    } else {
      initializeGlobe();
    }
  };
  if (reducedMotion.addEventListener) reducedMotion.addEventListener("change", motionChanged);
  else reducedMotion.addListener(motionChanged);

  updateHubMessage();
  initializeGlobe();
})();
