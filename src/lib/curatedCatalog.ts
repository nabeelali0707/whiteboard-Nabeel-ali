import type { CuratedTopicMeta } from '../types/whiteboard';

export const CURATED_TOPICS: CuratedTopicMeta[] = [
  {
    slug: 'how-does-a-motor-work',
    fixtureFile: '/fixtures/how-does-a-motor-work.json',
    title: 'How an Electric Motor Works',
    question: 'How does an electric motor work?',
    subject: 'Physics',
    gradeLevel: 'high_school',
    durationLabel: '2 min · 6 scenes',
    summary: 'See how permanent magnets, a current-carrying wire loop, and a split-ring commutator convert electricity into continuous rotation.',
    studyPack: {
      takeaways: [
        'Electric current moving through a magnetic field experiences a perpendicular magnetic force (Lorentz force).',
        'Opposite currents on the two sides of a wire loop create opposite forces, producing torque that spins the axle.',
        'Without a commutator, forces would reverse every half-turn and rock the loop back and forth.',
        'A split-ring commutator flips current direction every 180 degrees so torque stays in the same rotational direction.',
      ],
      formulas: [
        {
          label: 'Magnetic Force on Wire',
          expression: 'F = I · L · B · sin(θ)',
          variables: 'I = current (A), L = wire length (m), B = magnetic field (T)',
          note: 'Maximum force occurs when current is perpendicular (90°) to the magnetic field.',
        },
        {
          label: 'Loop Torque',
          expression: 'τ = N · I · A · B · sin(φ)',
          variables: 'N = coil turns, A = loop area (m²)',
          note: 'More coil turns or stronger magnets directly increase rotational torque.',
        },
      ],
      flashcards: [
        {
          id: 'motor-1',
          front: 'What two ingredients create the push inside a basic DC motor?',
          back: 'A steady magnetic field (from magnets) and electric current flowing through a wire loop.',
          beatRef: 2,
        },
        {
          id: 'motor-2',
          front: 'Why do the two sides of the wire loop get pushed in opposite directions?',
          back: 'Current flows away on one side of the loop and returns in the opposite direction on the other side.',
          beatRef: 4,
        },
        {
          id: 'motor-3',
          front: 'What problem does a split-ring commutator solve?',
          back: 'It reverses current every half-turn so the loop keeps spinning in one continuous direction instead of stalling.',
          beatRef: 5,
        },
        {
          id: 'motor-4',
          front: 'How can you make an electric motor spin with greater torque?',
          back: 'Increase the current, use stronger magnets, or wrap more turns of wire in the coil.',
          beatRef: 6,
        },
      ],
      practiceQuiz: [
        {
          id: 'mq-1',
          question: 'Why does a DC motor need a commutator?',
          options: [
            'To cool the copper coil during high-speed rotation',
            'To flip current every half-turn so torque keeps pushing the same way',
            'To convert AC wall power into static magnetic fields',
            'To increase the physical weight of the rotor',
          ],
          correctIndex: 1,
          explanation: 'Halfway round, the sides swap positions; flipping the current keeps the twisting force aligned.',
        },
        {
          id: 'mq-2',
          question: 'If current flows into the left side of the loop and back out the right side, how do the magnetic forces act?',
          options: [
            'Both sides are pushed upward equally',
            'Neither side moves until voltage drops',
            'One side is pushed up while the other is pushed down',
            'The magnets spin around the stationary wire',
          ],
          correctIndex: 2,
          explanation: 'Opposite current directions in the same field yield opposite forces, forming a twisting couple.',
        },
      ],
    },
    socraticQuiz: [
      {
        q: 'Why does a motor need a commutator?',
        key: 'It flips the current every half turn so the pushes keep turning the loop the same way',
        hint1: 'Think about what happens to the pushes once the loop is halfway round.',
        hint2: 'Halfway round, the side pushed up has moved to the opposite side, so the same push would reverse the spin.',
        explain: 'The commutator flips the current every half turn so the rotational twist always points the same way.',
      },
    ],
  },
  {
    slug: 'how-does-binary-search-work',
    fixtureFile: '/fixtures/how-does-binary-search-work.json',
    title: 'Binary Search Algorithm',
    question: 'How does binary search work?',
    subject: 'Computer Science',
    gradeLevel: 'high_school',
    durationLabel: '2 min · 9 scenes',
    summary: 'Trace lo, mid, and hi pointers across a sorted array step by step to see why halving the search space achieves O(log n) speed.',
    studyPack: {
      takeaways: [
        'Binary search requires the array to be sorted beforehand.',
        'Each comparison checks the middle element (mid) and eliminates half of the remaining candidates.',
        'Updating lo = mid + 1 or hi = mid - 1 shrinks the active range until target is found or lo > hi.',
        'Finding an item among 1,000,000 sorted entries takes at most ~20 comparisons.',
      ],
      formulas: [
        {
          label: 'Midpoint Index',
          expression: 'mid = lo + Math.floor((hi - lo) / 2)',
          variables: 'lo = left bound, hi = right bound (0-indexed)',
          note: 'Writing lo + (hi - lo) / 2 avoids integer overflow in fixed-width languages.',
        },
        {
          label: 'Time & Space Complexity',
          expression: 'Time: O(log₂ n)   |   Space: O(1) iterative',
          variables: 'n = number of sorted elements',
          note: 'Iterative binary search uses constant extra memory.',
        },
      ],
      flashcards: [
        {
          id: 'bs-1',
          front: 'What precondition must hold before running binary search?',
          back: 'The collection must already be sorted in monotonic order.',
          beatRef: 1,
        },
        {
          id: 'bs-2',
          front: 'What happens if arr[mid] < target?',
          back: 'The target cannot be in the left half, so we set lo = mid + 1.',
          beatRef: 4,
        },
        {
          id: 'bs-3',
          front: 'When does binary search terminate with "not found"?',
          back: 'When the search interval becomes empty (lo > hi).',
          beatRef: 7,
        },
        {
          id: 'bs-4',
          front: 'Roughly how many steps does binary search need for 1,000,000 sorted items?',
          back: 'At most 20 comparisons (since 2²⁰ = 1,048,576).',
          beatRef: 8,
        },
      ],
      practiceQuiz: [
        {
          id: 'bsq-1',
          question: 'If lo = 4 and hi = 6, what is mid = floor((lo + hi) / 2)?',
          options: ['4', '5', '6', '10'],
          correctIndex: 1,
          explanation: '(4 + 6) / 2 = 5, probing the center of the remaining three-element window.',
        },
        {
          id: 'bsq-2',
          question: 'What is the worst-case time complexity of binary search on n items?',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
          correctIndex: 1,
          explanation: 'Halving the interval each step requires at most log₂(n) + 1 steps.',
        },
      ],
    },
  },
  {
    slug: 'what-is-a-derivative',
    fixtureFile: '/fixtures/what-is-a-derivative.json',
    title: 'What Is a Derivative?',
    question: 'What is a derivative?',
    subject: 'Mathematics',
    gradeLevel: 'high_school',
    durationLabel: '2 min · 8 scenes',
    summary: 'Watch a secant line slide toward a single point on a curve until it becomes the exact tangent slope: instantaneous rate of change.',
    studyPack: {
      takeaways: [
        'Average rate of change is the slope of a secant line connecting two points separated by h.',
        'As the horizontal gap h shrinks toward 0, the secant line rotates into the tangent line.',
        'The derivative f\'(x) gives the exact slope of the curve at a single instant.',
        'Positive derivatives mean the function is climbing; negative mean falling; zero marks peaks or valleys.',
      ],
      formulas: [
        {
          label: 'Limit Definition of Derivative',
          expression: "f'(x) = lim(h→0) [f(x + h) - f(x)] / h",
          variables: 'h = horizontal step between secant points',
          note: 'Captures instantaneous rate of change as the step h approaches zero.',
        },
        {
          label: 'Power Rule',
          expression: 'd/dx (xⁿ) = n · xⁿ⁻¹',
          variables: 'n = real exponent',
          note: 'For y = x², the slope at any x is 2x.',
        },
      ],
      flashcards: [
        {
          id: 'der-1',
          front: 'What geometric line connects two distinct points on a curve?',
          back: 'A secant line, whose slope equals the average rate of change between them.',
          beatRef: 3,
        },
        {
          id: 'der-2',
          front: 'What happens to the secant line as the gap h approaches zero?',
          back: 'It approaches the tangent line, touching the curve at one point with exact instantaneous slope.',
          beatRef: 5,
        },
        {
          id: 'der-3',
          front: 'What does f\'(x) = 0 often indicate on a smooth curve?',
          back: 'A horizontal tangent — typically a local maximum, minimum, or flat inflection.',
          beatRef: 7,
        },
      ],
      practiceQuiz: [
        {
          id: 'dq-1',
          question: 'What does the derivative f\'(x) represent geometrically?',
          options: [
            'The total area shaded beneath the curve',
            'The slope of the tangent line at x',
            'The y-intercept of the graph',
            'The distance between the x-axis and curve',
          ],
          correctIndex: 1,
          explanation: 'Shrinking the secant interval to zero yields the tangent line slope at that exact x.',
        },
        {
          id: 'dq-2',
          question: 'Using f(x) = x², what is the slope f\'(3)?',
          options: ['3', '6', '9', '1.5'],
          correctIndex: 1,
          explanation: 'Since f\'(x) = 2x, evaluating at x = 3 gives 2 × 3 = 6.',
        },
      ],
    },
  },
  {
    slug: 'how-does-photosynthesis-work',
    fixtureFile: '/fixtures/how-does-photosynthesis-work.json',
    title: 'How Photosynthesis Works',
    question: 'How does photosynthesis work?',
    subject: 'Biology',
    gradeLevel: 'high_school',
    durationLabel: '2 min · 8 scenes',
    summary: 'Follow sunlight, water, and carbon dioxide inside a leaf chloroplast as plants assemble glucose sugar and release oxygen.',
    studyPack: {
      takeaways: [
        'Chlorophyll inside chloroplasts captures light energy to drive chemical reactions.',
        'Roots supply water (H₂O) and leaf stomata take in carbon dioxide (CO₂).',
        'Light reactions split water, releasing oxygen (O₂) as a vital byproduct.',
        'The Calvin cycle uses captured energy to assemble carbon atoms into glucose (C₆H₁₂O₆).',
      ],
      formulas: [
        {
          label: 'Overall Photosynthesis Equation',
          expression: '6 CO₂ + 6 H₂O + Light → C₆H₁₂O₆ + 6 O₂',
          variables: 'CO₂ = carbon dioxide, H₂O = water, C₆H₁₂O₆ = glucose',
          note: 'Transforms solar photon energy into stored chemical bonds.',
        },
      ],
      flashcards: [
        {
          id: 'pho-1',
          front: 'Which organelle inside plant cells carries out photosynthesis?',
          back: 'The chloroplast, packed with green chlorophyll pigment.',
          beatRef: 2,
        },
        {
          id: 'pho-2',
          front: 'Where does the oxygen gas (O₂) released by plants come from?',
          back: 'It comes from splitting water molecules (H₂O) during the light-dependent reactions.',
          beatRef: 4,
        },
        {
          id: 'pho-3',
          front: 'Through what tiny leaf pores does CO₂ enter the plant?',
          back: 'Stomata on the underside of leaves.',
          beatRef: 3,
        },
      ],
      practiceQuiz: [
        {
          id: 'pq-1',
          question: 'Which three inputs are required for photosynthesis?',
          options: [
            'Glucose, oxygen, and soil nitrogen',
            'Sunlight, water, and carbon dioxide',
            'Oxygen, starch, and heat',
            'Methane, sunlight, and minerals',
          ],
          correctIndex: 1,
          explanation: 'Plants combine CO₂ and H₂O powered by light to build glucose and release O₂.',
        },
      ],
    },
  },
  {
    slug: 'how-does-compound-interest-work',
    fixtureFile: '/fixtures/how-does-compound-interest-work.json',
    title: 'How Compound Interest Works',
    question: 'How does compound interest work?',
    subject: 'Economics & Earth',
    gradeLevel: 'high_school',
    durationLabel: '2 min · 8 scenes',
    summary: 'Compare linear simple interest against exponential compounding where interest earns interest over time.',
    studyPack: {
      takeaways: [
        'Simple interest is calculated solely on the initial principal each period, growing in a straight line.',
        'Compound interest adds each period\'s earned interest back into the principal, so future returns grow faster.',
        'Higher compounding frequency and longer time horizons amplify exponential curvature dramatically.',
      ],
      formulas: [
        {
          label: 'Compound Interest Formula',
          expression: 'A = P · (1 + r / n)^(n · t)',
          variables: 'P = principal, r = annual rate, n = compounds/yr, t = years',
          note: 'Exponential exponent (n·t) causes long-term divergence from simple interest.',
        },
        {
          label: 'Rule of 72 (Mental Shortcut)',
          expression: 'Doubling Time ≈ 72 / (r × 100)',
          variables: 'r = annual percentage rate',
          note: 'At 8% annual return, money doubles roughly every 9 years.',
        },
      ],
      flashcards: [
        {
          id: 'ci-1',
          front: 'How does compound interest differ from simple interest?',
          back: 'Simple interest earns only on principal; compound interest earns on principal plus accumulated prior interest.',
          beatRef: 2,
        },
        {
          id: 'ci-2',
          front: 'Using the Rule of 72, how long does money take to double at 6% interest?',
          back: 'Roughly 72 / 6 = 12 years.',
          beatRef: 6,
        },
      ],
      practiceQuiz: [
        {
          id: 'ciq-1',
          question: 'Why does a compound interest graph curve upward instead of staying straight?',
          options: [
            'Interest rates automatically rise every year',
            'Each period earns interest on a progressively larger balance',
            'Inflation shrinks the x-axis scale',
            'Banks double principal every month',
          ],
          correctIndex: 1,
          explanation: 'Adding earned interest to the base means each new percentage gain is larger in absolute dollars.',
        },
      ],
    },
  },
  {
    slug: 'what-is-dna',
    fixtureFile: '/fixtures/what-is-dna.json',
    title: 'What Is DNA?',
    question: 'What is DNA?',
    subject: 'Biology',
    gradeLevel: 'elementary',
    durationLabel: '2 min · 8 scenes',
    summary: 'Explore the double-helix ladder, complementary A–T and C–G base pairs, and how four chemical letters encode living instructions.',
    studyPack: {
      takeaways: [
        'DNA is the instruction manual inside almost every living cell.',
        'Its shape is a twisted ladder called a double helix with sugar-phosphate rails.',
        'Four chemical bases form the rungs: Adenine pairs only with Thymine (A–T), and Cytosine with Guanine (C–G).',
        'Specific sequences of bases act as genes that tell cells which proteins to build.',
      ],
      formulas: [
        {
          label: 'Chargaff Base-Pairing Rule',
          expression: 'A ↔ T   and   C ↔ G',
          variables: 'A = Adenine, T = Thymine, C = Cytosine, G = Guanine',
          note: 'Complementary pairing lets cells unzip and copy DNA accurately.',
        },
      ],
      flashcards: [
        {
          id: 'dna-1',
          front: 'Which base always pairs with Adenine (A) in DNA?',
          back: 'Thymine (T).',
          beatRef: 4,
        },
        {
          id: 'dna-2',
          front: 'Why is complementary base pairing useful when a cell divides?',
          back: 'Each unzipped strand serves as an exact template to rebuild its missing partner.',
          beatRef: 6,
        },
      ],
      practiceQuiz: [
        {
          id: 'dnaq-1',
          question: 'If one DNA strand reads A–G–C–T, what does the matching strand read?',
          options: ['A–G–C–T', 'T–C–G–A', 'C–T–A–G', 'G–A–T–C'],
          correctIndex: 1,
          explanation: 'A pairs with T, and G pairs with C, producing T–C–G–A.',
        },
      ],
    },
  },
  {
    slug: 'why-is-the-sky-blue',
    fixtureFile: '/fixtures/why-is-the-sky-blue.json',
    title: 'Why Is the Sky Blue?',
    question: 'Why is the sky blue?',
    subject: 'Physics',
    gradeLevel: 'elementary',
    durationLabel: '2 min · 8 scenes',
    summary: 'Discover how white sunlight splits into wavelengths and why air molecules scatter short blue waves across the sky.',
    studyPack: {
      takeaways: [
        'White sunlight actually contains every color of the rainbow, each with a different wavelength.',
        'Red light travels in long, gentle waves; blue and violet light travel in short, choppy waves.',
        'Tiny nitrogen and oxygen molecules in Earth\'s atmosphere scatter short blue waves far more strongly (Rayleigh scattering).',
        'At sunset, sunlight passes through much thicker air, scattering blue away and leaving warm reds and oranges.',
      ],
      formulas: [
        {
          label: 'Rayleigh Scattering Intensity',
          expression: 'I_scattered ∝ 1 / λ⁴',
          variables: 'λ = light wavelength',
          note: 'Halving the wavelength increases scattering by 16×, favoring blue over red.',
        },
      ],
      flashcards: [
        {
          id: 'sky-1',
          front: 'Why does blue light scatter more than red light in the atmosphere?',
          back: 'Blue light has a shorter wavelength that collides and scatters off tiny air molecules much more easily.',
          beatRef: 4,
        },
        {
          id: 'sky-2',
          front: 'Why do sunsets turn red and orange?',
          back: 'Low sunlight travels through far more atmosphere, scattering blue light away before it reaches your eyes.',
          beatRef: 7,
        },
      ],
      practiceQuiz: [
        {
          id: 'skyq-1',
          question: 'Which visible wavelength scatters most strongly off air molecules?',
          options: ['Long red waves', 'Short blue waves', 'Infrared waves', 'All colors scatter identically'],
          correctIndex: 1,
          explanation: 'Rayleigh scattering scales inversely with wavelength to the fourth power, strongly scattering short blue light.',
        },
      ],
    },
  },
  {
    slug: 'how-do-vaccines-work',
    fixtureFile: '/fixtures/how-do-vaccines-work.json',
    title: 'How Vaccines Work',
    question: 'How do vaccines work?',
    subject: 'Biology',
    gradeLevel: 'high_school',
    durationLabel: '2 min · 9 scenes',
    summary: 'See how harmless antigens train immune memory cells and antibodies without causing full disease.',
    studyPack: {
      takeaways: [
        'Pathogens carry recognizable surface markers called antigens.',
        'A vaccine introduces a weakened, inactive, or blueprint antigen that cannot cause full illness.',
        'B-cells and T-cells practice building matching antibodies and save long-lived memory cells.',
        'If the real pathogen later enters, memory cells respond rapidly before infection spreads.',
      ],
      formulas: [
        {
          label: 'Herd Immunity Threshold',
          expression: 'p_c = 1 - (1 / R₀)',
          variables: 'R₀ = basic reproduction number of pathogen',
          note: 'Higher contagiousness requires a higher immunized fraction to halt spread.',
        },
      ],
      flashcards: [
        {
          id: 'vac-1',
          front: 'What is an antigen?',
          back: 'A recognizable molecular marker on a pathogen that triggers an immune response.',
          beatRef: 2,
        },
        {
          id: 'vac-2',
          front: 'Why is the second encounter with a pathogen so much faster after vaccination?',
          back: 'Memory cells already know the exact antibody blueprint and multiply immediately.',
          beatRef: 7,
        },
      ],
      practiceQuiz: [
        {
          id: 'vq-1',
          question: 'What is the main purpose of introducing harmless antigens in a vaccine?',
          options: [
            'To permanently replace white blood cells',
            'To train immune memory cells without risking full infection',
            'To raise body temperature directly',
            'To dissolve cell membranes',
          ],
          correctIndex: 1,
          explanation: 'Memory cells store antibody blueprints so real exposure is neutralized rapidly.',
        },
      ],
    },
  },
  {
    slug: 'how-does-wi-fi-work',
    fixtureFile: '/fixtures/how-does-wi-fi-work.json',
    title: 'How Wi-Fi Works: Radio Waves & Data',
    question: 'How does Wi-Fi work?',
    subject: 'Computer Science',
    gradeLevel: 'university',
    durationLabel: '3 min · 15 scenes',
    summary: 'Encode binary 1s and 0s onto 2.4 GHz and 5 GHz electromagnetic carrier waves using modulation, packets, and router handshakes.',
    studyPack: {
      takeaways: [
        'Wi-Fi converts digital 1s and 0s into modulated electromagnetic radio waves (2.4 GHz, 5 GHz, or 6 GHz).',
        'Modulation alters wave amplitude, frequency, or phase (QAM) to pack multiple bits per symbol.',
        'Data travels in framed packets with addresses and error-checking bits so routers reassemble files cleanly.',
      ],
      formulas: [
        {
          label: 'Wave Speed Relationship',
          expression: 'c = λ · f',
          variables: 'c ≈ 3×10⁸ m/s, λ = wavelength, f = carrier frequency',
          note: '5 GHz has shorter waves (faster throughput, less wall penetration) than 2.4 GHz.',
        },
      ],
      flashcards: [
        {
          id: 'wifi-1',
          front: 'Why does 2.4 GHz Wi-Fi usually travel farther through walls than 5 GHz?',
          back: 'Longer wavelengths diffract and penetrate solid obstacles better than higher-frequency 5 GHz waves.',
          beatRef: 6,
        },
        {
          id: 'wifi-2',
          front: 'What is modulation in wireless communication?',
          back: 'Varying a carrier wave\'s amplitude, frequency, or phase to represent binary bits.',
          beatRef: 4,
        },
      ],
      practiceQuiz: [
        {
          id: 'wq-1',
          question: 'How does a Wi-Fi router send binary 1s and 0s through the air?',
          options: [
            'By modulating properties of radio carrier waves',
            'By sending tiny electrons directly across the room',
            'Using ultrasonic sound waves above 20 kHz',
            'By changing room air pressure',
          ],
          correctIndex: 0,
          explanation: 'Digital bits modulate radio waves at 2.4/5/6 GHz, which antennas decode back into binary packets.',
        },
      ],
    },
  },
  {
    slug: 'what-causes-the-tides',
    fixtureFile: '/fixtures/what-causes-the-tides.json',
    title: 'What Causes the Tides?',
    question: 'What causes the tides?',
    subject: 'Economics & Earth',
    gradeLevel: 'high_school',
    durationLabel: '2 min · 8 scenes',
    summary: 'Understand why the Moon\'s gravitational gradient creates two opposite ocean bulges as Earth rotates beneath them.',
    studyPack: {
      takeaways: [
        'Gravity weakens with distance: the Moon pulls slightly harder on Earth\'s near side than its center, and less on the far side.',
        'That difference (tidal force) stretches oceans into two opposite bulges — one facing the Moon, one opposite it.',
        'As Earth spins once every 24 hours, coastlines rotate through two high tides and two low tides.',
        'When the Sun and Moon align (new/full moon), spring tides amplify the tidal range.',
      ],
      formulas: [
        {
          label: 'Tidal Force Scaling',
          expression: 'F_tidal ∝ M / r³',
          variables: 'M = attracting mass, r = distance to center',
          note: 'Because tidal force scales as 1/r³, the nearby Moon dominates over the much heavier but distant Sun.',
        },
      ],
      flashcards: [
        {
          id: 'tide-1',
          front: 'Why are there TWO high-tide bulges on Earth at once?',
          back: 'Gravity pulls the near ocean toward the Moon while pulling Earth\'s solid center slightly away from the far-side ocean.',
          beatRef: 4,
        },
        {
          id: 'tide-2',
          front: 'What causes extra-high "spring tides"?',
          back: 'The Sun, Earth, and Moon align in a line so solar and lunar tidal bulges reinforce each other.',
          beatRef: 7,
        },
      ],
      practiceQuiz: [
        {
          id: 'tq-1',
          question: 'Why does the Moon affect Earth\'s tides more than the much larger Sun?',
          options: [
            'The Sun has zero gravitational pull on water',
            'Tidal force depends on distance cubed (1/r³), and the Moon is much closer',
            'Moonlight heats ocean currents',
            'Earth orbits the Moon faster',
          ],
          correctIndex: 1,
          explanation: 'Gravitational gradient falls off as 1/r³, making proximity far more influential than total mass.',
        },
      ],
    },
  },
  {
    slug: 'what-is-a-black-hole',
    fixtureFile: '/fixtures/what-is-a-black-hole.json',
    title: 'What Is a Black Hole?',
    question: 'What is a black hole?',
    subject: 'Physics',
    gradeLevel: 'university',
    durationLabel: '3 min · 12 scenes',
    summary: 'Examine extreme spacetime curvature, escape velocity exceeding light speed, the event horizon, and Schwarzschild radius.',
    studyPack: {
      takeaways: [
        'A black hole forms when massive matter compresses below its Schwarzschild radius.',
        'Gravity is spacetime curvature: steepening the curvature raises the escape velocity required to leave.',
        'At the event horizon, escape velocity equals the speed of light c — nothing inside can return outward.',
        'Far outside the horizon, a black hole\'s gravity behaves just like any star of equal mass.',
      ],
      formulas: [
        {
          label: 'Schwarzschild Radius',
          expression: 'R_s = (2 · G · M) / c²',
          variables: 'G = gravitational constant, M = mass, c = speed of light',
          note: 'Defines the event horizon radius for a non-rotating spherical mass.',
        },
      ],
      flashcards: [
        {
          id: 'bh-1',
          front: 'What defines the event horizon of a black hole?',
          back: 'The boundary where escape velocity equals the speed of light c, making it a one-way surface.',
          beatRef: 5,
        },
        {
          id: 'bh-2',
          front: 'Would Earth get sucked in immediately if the Sun became a black hole of the same mass?',
          back: 'No — Earth\'s orbit depends on total mass and distance, which would stay identical.',
          beatRef: 9,
        },
      ],
      practiceQuiz: [
        {
          id: 'bhq-1',
          question: 'What happens to escape velocity at the event horizon?',
          options: [
            'It drops to zero',
            'It reaches the speed of light c',
            'It equals Earth\'s orbital speed',
            'It reverses direction outward',
          ],
          correctIndex: 1,
          explanation: 'At R_s, even photons moving at c lack enough energy to escape outward.',
        },
      ],
    },
  },
  {
    slug: 'what-is-sound',
    fixtureFile: '/fixtures/what-is-sound.json',
    title: 'The Secret World of Sound',
    question: 'What is sound?',
    subject: 'Physics',
    gradeLevel: 'elementary',
    durationLabel: '2 min · 8 scenes',
    summary: 'See how vibrating objects push air molecules into compression waves whose frequency sets pitch and amplitude sets loudness.',
    studyPack: {
      takeaways: [
        'Sound begins whenever an object vibrates back and forth.',
        'Vibrations squeeze and stretch neighboring air molecules into longitudinal pressure waves.',
        'Faster vibrations (higher frequency in Hz) create higher pitch; taller waves (amplitude) sound louder.',
        'Sound needs a medium (air, water, or solid) — it cannot travel through empty space.',
      ],
      formulas: [
        {
          label: 'Wave Speed Equation',
          expression: 'v = f · λ',
          variables: 'v ≈ 343 m/s in air, f = frequency (Hz), λ = wavelength (m)',
          note: 'Higher-frequency notes have proportionally shorter wavelengths.',
        },
      ],
      flashcards: [
        {
          id: 'snd-1',
          front: 'Why can sound not travel through outer space?',
          back: 'Space is a vacuum without air or molecules to bump together and pass vibrations along.',
          beatRef: 4,
        },
        {
          id: 'snd-2',
          front: 'Which property of a sound wave determines its pitch?',
          back: 'Frequency (measured in Hertz, cycles per second).',
          beatRef: 6,
        },
      ],
      practiceQuiz: [
        {
          id: 'sq-1',
          question: 'If you pluck a guitar string harder without changing its length, what changes?',
          options: [
            'The amplitude grows, making the sound louder',
            'The pitch jumps an octave',
            'The speed of sound doubles',
            'The wave becomes a vacuum',
          ],
          correctIndex: 0,
          explanation: 'Larger vibrations increase wave amplitude (loudness) while frequency (pitch) stays fixed.',
        },
      ],
    },
  },
];
