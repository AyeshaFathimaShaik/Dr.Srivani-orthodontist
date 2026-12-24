
    /* =========================================================================
       1. CLINIC & ASSET CONFIGURATION
       ========================================================================= */
    const CLINIC_CONFIG = {
      doctorName: "Dr. Srivani",
      designation: "Orthodontist",
      location: "Hyderabad, Telangana, India",
      whatsappNumber: "", // Digits only with country code, e.g. "91XXXXXXXXXX"
      phoneDisplay: "Clinic number ready to configure",
      email: "Email placeholder",
      address: "Hyderabad, Telangana — address & hours placeholder",
      defaultGreeting: "Hello Dr. Srivani's clinic, I would like to book an orthodontic consultation."
    };

    const SPATIAL_ASSETS = {
  "tooth_cutout": "./assets/tooth_cutout.webp",
  "chair_scene": "./assets/chair_scene.webp",
  "smile": "./assets/smile.webp",
  "braces": "./assets/braces.webp",
  "ceramic": "./assets/ceramic.webp",
  "aligners": "./assets/aligners.webp"
};
    const SPATIAL_DEPTHS = {
  "tooth_cutout": "./assets/depth/tooth_cutout_depth.webp"
};

    document.querySelectorAll("img[data-asset]").forEach((img) => {
      const k = img.getAttribute("data-asset");
      if (SPATIAL_ASSETS[k]) img.src = SPATIAL_ASSETS[k];
    });

    document.getElementById("cfg-phone").textContent = CLINIC_CONFIG.whatsappNumber
      ? "+" + CLINIC_CONFIG.whatsappNumber
      : CLINIC_CONFIG.phoneDisplay;
    document.getElementById("cfg-address").textContent = CLINIC_CONFIG.address;
    document.getElementById("cfg-email").textContent = CLINIC_CONFIG.email;

    function lerp(a, b, t) { return a + (b - a) * t; }

    function sampleKeys(keys, p) {
      let a = keys[0], b = keys[keys.length - 1];
      for (let i = 0; i < keys.length - 1; i++) {
        if (p >= keys[i].p && p <= keys[i + 1].p) { a = keys[i]; b = keys[i + 1]; break; }
      }
      const span = Math.max(b.p - a.p, 0.0001);
      const u = Math.min(Math.max((p - a.p) / span, 0), 1);
      const s = u * u * (3 - 2 * u);
      const out = {};
      for (const k in a) {
        if (k !== "p") out[k] = lerp(a[k], b[k], s);
      }
      return out;
    }

    /* =========================================================================
       3. WHOLE-PAGE 3D SPATIAL MULTI-TOOTH + DUAL-ARC ORBITAL RINGS (3 TEETH)
       ========================================================================= */
    const TOOTH_VERT = `
      uniform sampler2D uDepthMap;
      uniform float uDepth;
      varying vec2 vUv;
      varying float vDepth;
      varying vec3 vNormalDir;

      void main() {
        vUv = uv;
        float d = texture2D(uDepthMap, uv).r;
        vDepth = d;
        vec3 pos = position;
        pos.z += (d - 0.35) * uDepth;

        float dx = texture2D(uDepthMap, uv + vec2(0.016, 0.0)).r - d;
        float dy = texture2D(uDepthMap, uv + vec2(0.0, 0.016)).r - d;
        vNormalDir = normalize(vec3(-dx * 2.8, -dy * 2.8, 1.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `;

    const TOOTH_FRAG = `
      uniform sampler2D uTexture;
      uniform float uOpacity;
      uniform vec2 uPointer;
      varying vec2 vUv;
      varying float vDepth;
      varying vec3 vNormalDir;

      void main() {
        vec4 tex = texture2D(uTexture, vUv);
        if (tex.a < 0.08) discard;
        vec3 lightDir = normalize(vec3(uPointer.x * 1.4 + 0.3, -uPointer.y * 1.1 + 0.35, 1.3));
        float spec = pow(max(dot(vNormalDir, lightDir), 0.0), 12.0) * vDepth;
        vec3 rim = vec3(0.68, 0.80, 1.0) * spec * 0.24;
        gl_FragColor = vec4(tex.rgb + rim, tex.a * uOpacity);
      }
    `;

    function initMultiToothOrbital() {
      const layer = document.getElementById("spatial-drift-layer");
      const canvas = document.getElementById("orbital-canvas");
      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let usingFallback = false;
      let px = 0, py = 0, spx = 0, spy = 0;

      function enableFallback() {
        usingFallback = true;
        layer.classList.add("use-fallback");
        const fb1 = document.getElementById("orbital-fallback-1");
        if (fb1) { fb1.style.left = "36%"; fb1.style.top = "14%"; fb1.style.opacity = "0.34"; }
      }

      window.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        px = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
        py = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      }, { passive: true });

      const isRelFile = window.location.protocol === "file:" && !SPATIAL_ASSETS.tooth_cutout.startsWith("data:");
      if (typeof window.THREE === "undefined" || isRelFile) { enableFallback(); return; }

      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
      } catch (e) {
        enableFallback();
        return;
      }

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 60);
      camera.position.set(0, 0, 11.5);

      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin("anonymous");
      const tex = loader.load(SPATIAL_ASSETS.tooth_cutout, () => {}, undefined, enableFallback);
      tex.colorSpace = THREE.SRGBColorSpace;
      const dTex = loader.load(SPATIAL_DEPTHS.tooth_cutout);

      function makeToothOrbital(scaleBase, ringColor, dotColor, ringTilt) {
        const rig = new THREE.Group();
        const geo = new THREE.PlaneGeometry(1.75, 2.38, 36, 48);
        const mat = new THREE.ShaderMaterial({
          vertexShader: TOOTH_VERT,
          fragmentShader: TOOTH_FRAG,
          transparent: true,
          depthWrite: true,
          alphaTest: 0.18,
          uniforms: {
            uTexture: { value: tex },
            uDepthMap: { value: dTex },
            uDepth: { value: 0.72 },
            uOpacity: { value: 0.55 },
            uPointer: { value: new THREE.Vector2(0, 0) }
          }
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 2;
        rig.add(mesh);

        const ringGroup = new THREE.Group();
        ringGroup.rotation.set(ringTilt[0], ringTilt[1], ringTilt[2]);
        const ringMat = new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.52, depthTest: true, depthWrite: false });
        ringGroup.add(new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.011, 8, 96), ringMat));
        const dotMat = new THREE.MeshBasicMaterial({ color: dotColor, transparent: true, opacity: 0.92, depthTest: true });
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), dotMat);
        ringGroup.add(dot);
        rig.add(ringGroup);
        scene.add(rig);
        return { rig, mat, ringGroup, ringMat, dotMat, dot, scaleBase };
      }

      const teeth = [
        makeToothOrbital(0.78, 0xB5A7FF, 0x8CE9F5, [Math.PI * 0.36, -0.20, 0.24]),
        makeToothOrbital(0.52, 0x8CE9F5, 0xB5A7FF, [Math.PI * 0.42,  0.26, -0.35]),
        makeToothOrbital(0.46, 0xB5A7FF, 0x8CE9F5, [Math.PI * 0.32, -0.32,  0.48])
      ];

      const pCount = window.innerWidth < 780 ? 28 : 60;
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        pPos[i * 3] = (Math.random() - 0.5) * 19;
        pPos[i * 3 + 1] = (Math.random() - 0.5) * 12;
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 7 - 2;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
      const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x8CE9F5, size: 0.036, transparent: true, opacity: 0.30 }));
      scene.add(pts);

      function resize() {
        const w = window.innerWidth, h = window.innerHeight;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      resize();
      window.addEventListener("resize", resize);

      let targetP = 0, curP = 0;
      function onScroll() {
        const maxS = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
        targetP = Math.min(Math.max(window.scrollY / maxS, 0), 1);
      }
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
      curP = targetP;

      const PATHS = [
        [{ p: 0.0, x: -3.2, y:  2.0, z: -1.5, op: 0.42 }, { p: 0.35, x:  4.5, y:  0.8, z: -2.0, op: 0.36 }, { p: 0.7, x: -4.0, y: -0.6, z: -2.2, op: 0.34 }, { p: 1.0, x:  3.6, y:  0.4, z: -1.8, op: 0.36 }],
        [{ p: 0.0, x:  0.6, y: -2.0, z: -2.2, op: 0.34 }, { p: 0.4,  x: -4.4, y:  1.4, z: -2.2, op: 0.30 }, { p: 0.8, x:  4.2, y: -1.5, z: -2.4, op: 0.28 }, { p: 1.0, x: -3.0, y:  1.8, z: -2.2, op: 0.30 }],
        [{ p: 0.0, x: -5.0, y: -1.4, z: -2.6, op: 0.28 }, { p: 0.5,  x:  0.2, y:  2.4, z: -2.8, op: 0.26 }, { p: 1.0, x:  4.8, y: -1.8, z: -2.6, op: 0.28 }]
      ];

      const clock = new THREE.Clock();
      let rafId = 0;
      function loop() {
        if (usingFallback) { rafId = 0; return; }
        if (!prefersReduced) rafId = requestAnimationFrame(loop);
        const t = prefersReduced ? 0 : clock.getElapsedTime();
        curP += (targetP - curP) * 0.075;
        spx += (px - spx) * 0.06;
        spy += (py - spy) * 0.06;
        const mobileScale = window.innerWidth < 960 ? 0.68 : 1.0;
        const mobOp = window.innerWidth < 960 ? 0.75 : 1.0;
        teeth.forEach((item, idx) => {
          const pose = sampleKeys(PATHS[idx], curP);
          const phase = idx * 2.1;
          item.rig.position.set(
            pose.x + Math.sin(t * 0.45 + phase) * 0.48 - spx * (0.25 + idx * 0.08),
            pose.y + Math.cos(t * 0.55 + phase) * 0.36 + spy * (0.18 + idx * 0.06),
            pose.z
          );
          item.rig.scale.setScalar(item.scaleBase * mobileScale);
          item.rig.rotation.y = Math.sin(t * 0.4 + phase) * 0.26 + curP * Math.PI * (0.5 + idx * 0.25);
          item.rig.rotation.x = Math.cos(t * 0.35 + phase) * 0.10;
          const angle = t * (0.82 - idx * 0.14) + phase;
          item.dot.position.set(Math.cos(angle) * 1.62, Math.sin(angle) * 1.62, 0);
          item.ringGroup.rotation.z += 0.0022 * (idx % 2 === 0 ? 1 : -1);
          item.mat.uniforms.uOpacity.value = pose.op * mobOp;
          item.mat.uniforms.uPointer.value.set(spx, spy);
          item.ringMat.opacity = pose.op * 0.92 * mobOp;
          item.dotMat.opacity = Math.min(1, pose.op * 1.6);
        });
        pts.rotation.y = t * 0.016 + spx * 0.04;
        renderer.render(scene, camera);
      }
      loop();
      window.addEventListener("beforeunload", () => {
        if (rafId) cancelAnimationFrame(rafId);
        pts.geometry.dispose();
        renderer.dispose();
      });
    }

    /* =========================================================================
       4. CONTINUOUS SCROLL-LINKED FLOAT PARALLAX FOR PATHWAYS & SMILE PORTRAIT
       ========================================================================= */
    function initScrollParallax() {
      const items = Array.from(document.querySelectorAll("[data-parallax-media]"));
      const reveals = Array.from(document.querySelectorAll(".reveal-item"));

      const revObs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add("is-visible");
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
      reveals.forEach((el) => revObs.observe(el));

      let ticking = false;
      function update() {
        const vh = window.innerHeight || 1;
        const mobile = window.innerWidth < 960;
        items.forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.bottom < -120 || r.top > vh + 120) return;
          const centerNorm = (r.top + r.height * 0.5 - vh * 0.5) / vh;
          const dir = parseFloat(el.getAttribute("data-tilt-dir") || "1");
          const ty = centerNorm * (mobile ? 18 : 34);
          const ry = mobile ? 0 : centerNorm * dir * 7.5;
          const rx = mobile ? 0 : -centerNorm * 4.5;
          el.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        });
        ticking = false;
      }

      window.addEventListener("scroll", () => {
        if (!ticking) {
          requestAnimationFrame(update);
          ticking = true;
        }
      }, { passive: true });
      update();
    }

    /* =========================================================================
       5. NAVIGATION, FAQ ACCORDION & WHATSAPP CONSULTATION
       ========================================================================= */
    const menuToggle = document.getElementById("menu-toggle");
    const mobileDrawer = document.getElementById("mobile-drawer");
    function closeMobileMenu() {
      menuToggle.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
      mobileDrawer.classList.remove("open");
      mobileDrawer.setAttribute("aria-hidden", "true");
    }
    menuToggle.addEventListener("click", () => {
      const open = !mobileDrawer.classList.contains("open");
      menuToggle.classList.toggle("open", open);
      menuToggle.setAttribute("aria-expanded", String(open));
      mobileDrawer.classList.toggle("open", open);
      mobileDrawer.setAttribute("aria-hidden", String(!open));
    });

    document.querySelectorAll('a[href^="#"]').forEach((a) => {
      a.addEventListener("click", (e) => {
        const href = a.getAttribute("href");
        if (!href || href === "#") return;
        const target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();
        closeMobileMenu();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    const navIds = ["home", "treatments", "smile", "about", "faq", "contact"];
    const navObs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        document.querySelectorAll(".nav-links a").forEach((a) => {
          a.classList.toggle("active", a.getAttribute("href") === "#" + id);
        });
      });
    }, { rootMargin: "-30% 0px -55% 0px" });
    navIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) navObs.observe(el);
    });

    document.querySelectorAll("#faq-list .faq-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = btn.closest(".faq-item");
        const willOpen = !item.classList.contains("open");
        document.querySelectorAll("#faq-list .faq-item").forEach((other) => {
          other.classList.remove("open");
          other.querySelector(".faq-trigger").setAttribute("aria-expanded", "false");
        });
        if (willOpen) {
          item.classList.add("open");
          btn.setAttribute("aria-expanded", "true");
        }
      });
    });

    function openModal(id) {
      const m = document.getElementById(id);
      if (m) { m.classList.add("open"); document.body.style.overflow = "hidden"; }
    }
    function closeModal(id) {
      const m = document.getElementById(id);
      if (m) {
        m.classList.remove("open");
        if (!document.querySelector(".modal-backdrop.open")) document.body.style.overflow = "";
      }
    }
    document.querySelectorAll("[data-close-modal]").forEach((b) => {
      b.addEventListener("click", () => closeModal(b.getAttribute("data-close-modal")));
    });
    document.querySelectorAll(".modal-backdrop").forEach((bd) => {
      bd.addEventListener("click", (e) => { if (e.target === bd) closeModal(bd.id); });
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop.open").forEach((m) => closeModal(m.id));
      }
    });

    function buildWaText() {
      const name = document.getElementById("wa-name").value.trim();
      const interest = document.getElementById("wa-interest").value;
      const notes = document.getElementById("wa-notes").value.trim();
      return [
        CLINIC_CONFIG.defaultGreeting,
        name ? `Name: ${name}` : null,
        `Treatment: ${interest}`,
        notes ? `Notes: ${notes}` : null,
        `Location: ${CLINIC_CONFIG.location}`
      ].filter(Boolean).join("\n");
    }

    function openWhatsAppModal() {
      const sub = document.getElementById("wa-subtitle");
      const btn = document.getElementById("wa-submit-btn");
      document.getElementById("wa-feedback").textContent = "";
      if (CLINIC_CONFIG.whatsappNumber) {
        sub.textContent = "Share your details to continue on WhatsApp.";
        btn.textContent = "Open WhatsApp";
      } else {
        sub.textContent = "Prepare your consultation message below (configure CLINIC_CONFIG.whatsappNumber to launch WhatsApp directly).";
        btn.textContent = "Copy Consultation Message";
      }
      openModal("wa-modal");
    }

    document.getElementById("whatsapp-cta").addEventListener("click", openWhatsAppModal);
    document.getElementById("mobile-wa-fab").addEventListener("click", openWhatsAppModal);

    document.getElementById("wa-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const msg = buildWaText();
      const clean = CLINIC_CONFIG.whatsappNumber.replace(/\D/g, "");
      if (clean) {
        window.open(`https://wa.me/${clean}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
      } else {
        copyWaText(msg);
      }
    });
    document.getElementById("wa-copy-btn").addEventListener("click", () => copyWaText(buildWaText()));

    function copyWaText(text) {
      const fb = document.getElementById("wa-feedback");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          fb.textContent = "Message copied to clipboard.";
        }).catch(() => {
          fb.textContent = "Ready: " + text.replace(/\n/g, " | ");
        });
      } else {
        fb.textContent = "Ready: " + text.replace(/\n/g, " | ");
      }
    }

    window.addEventListener("load", () => {
      initMultiToothOrbital();
      initScrollParallax();
    });
 