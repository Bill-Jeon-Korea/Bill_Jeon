window.GSMA_I18N = window.GSMA_I18N || {};
window.GSMA_I18N.en = {
  title: 'GSMA Golf Swing Motion Analysis',
  desc: 'GSMA finds 14 swing positions (P0–P13) in a single swing video and shows four tour players’ swings as realistic 3D motion',
  brandSub: 'Golf Swing Motion Analysis',
  ui: {
    skip: 'Skip to content', menu: 'All categories', close: 'Close', lang: 'Choose language', topNav: 'Main menu', sideNav: 'Categories',
    prev: 'Previous', next: 'Next', profile: 'Profile', update: 'Last updated January 2, 2027', engine: 'Analysis engine v0.2.3'
  },
  groups: { home: 'Home', motion: '3D motion', analysis: 'Swing analysis', check: 'Validation', program: 'Program' },
  pages: {
    home: ['Overview', 'One swing video, measured and rebuilt in 3D', ''],
    videos: ['3D motion videos', '3D motion videos', 'Four tour swings, analysed from video and rebuilt with realistic 3D figures. Playback is four times slower than real life while the camera circles the player once.'],
    viewer: ['3D viewer', 'Turn the swing around in 3D', 'Drag to watch the swing from any direction. You can change the speed or jump straight to any position from P1 to P13.'],
    results: ['Results by position', 'Body position values', 'The program produced these results automatically, with no manual editing. Pick a position to change the overlay image and the numbers. <b>Nelly Δ</b> in the table is the difference from the reference swing (Nelly) built into the program.'],
    phases: ['P0–P13 definitions', 'P0–P13 position definitions', 'The swing is split into 14 moments from address to finish. Select one to open its analysis result.'],
    pipeline: ['How it works', 'Eight analysis steps', 'A video goes through these eight steps in order, ending in an Excel file and images.'],
    accuracy: ['Accuracy', 'Accuracy checks (v0.2.3)', 'For Haeran Ryu and Nelly Korda, the reference is a visual reading of enlarged frames. For Aaron Rai and Tiger Woods, it is an earlier, partly manual analysis. Arrows show values before and after the fixes.'],
    compare: ['Frame comparison', 'Frame-by-frame comparison', 'The gap between the frames found by engine v0.2.3 and the reference frames. Left of each arrow is v0.2.0, right is v0.2.3.'],
    history: ['Changes', 'What changed in each version', 'Every fix was rechecked on the earlier videos, and only changes that improved accuracy were kept.'],
    screens: ['Program screens', 'Program screens', 'The desktop program (<code>GSMA.exe</code>, built with PySide6), captured while running on Linux. Select an image to enlarge it.'],
    install: ['Install and run', 'Install and run', 'Build the Windows installer, or run the program from source.'],
    scope: ['Status and scope', 'Status and scope', 'What works today and what is still to do.']
  },
  players: {
    aaron: ['Aaron Rai', '30 fps real time · Driver'],
    tiger: ['Tiger Woods', 'Slow motion · Driver'],
    ryu: ['Haeran Ryu', 'LPGA · 30 fps real time · Driver'],
    korda: ['Nelly Korda', 'LPGA · Slow motion · Iron']
  },
  home: {
    lead: 'Give GSMA a golf swing video and it tracks the joints and the club shaft, finds 14 positions from address to finish, and writes shoulder and hip rotation plus elbow, knee and club angles to Excel and overlay images.',
    cta1: 'Watch the 3D motion', cta2: 'See the analysis',
    stats: [['14', 'swing positions found automatically (P0–P13)'], ['13/13', 'Haeran Ryu positions within 1 frame of a visual reading'], ['8', 'analysis steps from video to results'], ['4', 'tour players analysed (2 men, 2 women)']],
    playersH: 'Go straight to a player', see3d: '3D video', seeData: 'Analysis',
    exploreH: 'Explore',
    note: 'This is a demo of real results that the program produced in advance. It does not analyse videos in the browser.'
  },
  videos: {
    pick: 'Choose a player', jump: 'Jump to a position', facts: ['Tempo', 'Club', 'Source video', 'Figure'],
    clubs: { driver: 'Driver', iron: 'Iron' }, realtime: '30 fps real time', slowmo: 'Slow motion (about {k}×)',
    openViewer: 'Turn this swing around in the 3D viewer', speed: 'Playback speed', slow: '4× slower', slower: '8× slower',
    fallback: 'This browser cannot play the video.',
    aboutH: 'How was this made?',
    about: [
      ['Motion', 'A human skeleton model follows the shoulder, elbow, wrist and hip positions and the shaft angle found in the video. The calculation keeps every joint within human range, both hands on the grip, and the arms clear of the body.'],
      ['What is estimated', 'The Tiger Woods video shows both the front and the down-the-line view, so depth follows the video. The other three have a front view only, so their depth and trunk rotation are estimates. Footwork and gaze are generic too.'],
      ['Figures', 'These are generic male and female models, not the players’ own faces or builds. For numbers, use the results by position rather than the 3D picture.']
    ]
  },
  viewer: {
    open: 'Open full size', start: 'Open the 3D viewer', size: 'The first visit downloads about 25 MB.', frame: '3D swing viewer',
    tips: [['Drag', 'rotate'], ['Wheel or pinch', 'zoom'], ['Right-drag', 'move'], ['Double-click', 'reset the view'], ['Space bar', 'play or pause']]
  },
  results: {
    pick: 'Choose a video', summary: ['Tempo (backswing:downswing)', 'Frame rate', 'Estimated slow-motion factor', 'Shaft detection rate', 'Analysed section', 'Analysis time'],
    range: 'frames {a}–{b}', sec: '{n} s', strip: 'Swing positions', prev: 'Previous position', next: 'Next position', play: 'Auto play', stop: 'Stop',
    def: 'Definition', rule: 'How it was found', est: 'Estimated', th: ['Metric', 'Value', 'Nelly Δ'], cap: 'frame {f} · {t} s', alt: 'overlay image', zoom: 'Enlarge',
    metrics: {
      ShoulderTilt: 'Shoulder tilt (°)', ShoulderRotation: 'Shoulder rotation (°)', HipTilt: 'Hip tilt (°)', HipRotation: 'Hip rotation (°)', XFactor: 'X-Factor (°)',
      LeftElbow: 'Left elbow (°)', RightElbow: 'Right elbow (°)', LeftShoulder: 'Left shoulder (°)', RightShoulder: 'Right shoulder (°)', LeftKnee: 'Left knee (°)', RightKnee: 'Right knee (°)',
      ClubAngle: 'Club angle (°)', HeadX: 'Head X (%)', HeadY: 'Head Y (%)'
    },
    chartH: 'Shoulder and hip rotation by position (°)', s1: 'Shoulder rotation', s2: 'Hip rotation', chartAlt: 'Line chart of shoulder and hip rotation at each position',
    chartNote: 'Depth is estimated from a single camera, so these values are smaller than the real rotation. Select the chart to jump to a position.'
  },
  phaseDef: {
    P0: 'The most stable address frame before the swing starts', P1: 'Still position just before the swing starts', P2: 'Shaft at 45° to the ground in the backswing', P3: 'Shaft parallel to the ground in the backswing',
    P4: 'Left arm parallel to the ground', P5: 'Top of the backswing, where the clubhead stops', P6: 'Change to the downswing, shaft at 135° to the ground', P7: 'Shaft parallel to the ground in the downswing',
    P8: 'The moment the ball is struck', P9: 'Just after impact, shaft at 45° to the ground', P10: 'Shaft parallel to the ground in the follow-through', P11: 'Right arm parallel to the ground',
    P12: 'Highest point of the grip in the follow-through', P13: 'Still position after the swing ends'
  },
  phaseGroups: { setup: 'Setup', back: 'Backswing', down: 'Downswing', through: 'Follow-through and finish' },
  pipeline: [
    ['Video input', 'mp4, mov and avi, including non-English file paths'],
    ['Preparation', 'Picks the front view in split screens, skips cuts and fades, and estimates the slow-motion factor'],
    ['Pose detection', 'Finds 33 body points with MediaPipe Pose Landmarker and stores them for reuse'],
    ['Smoothing', 'Fills in outliers and smooths the tracks with a Savitzky-Golay filter'],
    ['Club tracking', 'Corrects camera shake, then scores every direction from the grip to follow the shaft'],
    ['Position detection', 'Chooses the 14 frames P0–P13 from hand and club path rules'],
    ['Metrics', 'Shoulder and hip tilt and rotation, X-Factor, elbow, shoulder, knee and club angles, head position, tempo'],
    ['Output', '7 Excel sheets, 14 overlay images, a session file and optional CSV']
  ],
  accuracy: {
    cards: [
      ['Haeran Ryu', '30 fps real time', [['Positions within ±1 frame (visual reference)', '11/13 → 13/13'], ['P13 finish (reference 102)', '163 → 102'], ['Tempo (reference about 2.9:1)', '4.9 → 2.9 : 1'], ['Mean shaft error, follow-through and finish', '170° → 15°'], ['Analysis time', '31 s']], ''],
      ['Tiger Woods', 'Slow motion, about 15×', [['Frames with club angle within 20°', '81% → 94%'], ['Finish section within 20°', '32% → 80%'], ['Metric error on the same frame', '0–1°'], ['Position error (in real-time frames)', '1.4 or less'], ['Analysis time', '148 s']], ''],
      ['Aaron Rai', '30 fps real time', [['Frames with club angle within 20°', '98%'], ['P1 address (earlier value 232)', '235 → 232'], ['Positions within ±1 frame', '11 / 14'], ['Median club angle error', '2.0°'], ['Analysis time', '44 s']], ''],
      ['Nelly Korda', 'Iron · slow motion, about 9.4×', [['Positions within ±1.5 real-time frames (visual reference)', '6 / 6'], ['Mean position error (in real-time frames)', '0.26 (max 0.74)'], ['P8 impact (reference 305.5)', '308'], ['Shaft detection rate', '86%'], ['Analysis time', 'about 110 s']], 'Of two videos, we show the second (iron), which covers address to finish. The first (driver) starts after the takeaway has begun, so P0 and P1 cannot be judged.']
    ],
    motionH: '3D motion checks', motionSub: 'Four players × male and female figures, 8 combinations',
    motion: [['Frames outside human joint range', '0%'], ['Median hand position error (front view)', '2.6–6.0 cm'], ['Median shaft angle error (front view)', '0.6–1.2°'], ['Largest gap between hands and grip', '6.2 mm']],
    motionNote: 'Compared with the front-view videos. Depth was checked against video for Tiger Woods only.'
  },
  compare: {
    step: 'Position', engine: 'engine', diff: 'difference', visual: 'visual reference', prev: 'earlier analysis', names: { ryu: 'Ryu', tiger: 'Tiger', aaron: 'Aaron', korda: 'Korda' },
    legend: ['Within 2 frames', 'Within 6 frames', 'More than 6 frames'],
    notesH: 'Reading the table',
    notes: [
      'Ryu P0 is an estimate by definition, so it has no reference.',
      'The Korda video is slow motion (about 9.4×), so 9 video frames equal 1 real-time frame. Colours use the difference in real-time frames, and only the 6 positions that can be judged clearly by eye have a reference.',
      'In the Tiger video, the clubhead already moves at frames 12–18, so the new P1 (22) is closer to reality.',
      'Aaron P13 (309) and Tiger P13 (678) are based on the moment the hands stop, which differs from the earlier definition. Both are finish positions.',
      'In a 30 fps downswing the shaft is almost invisible because of motion blur, so club values there are close to an estimate from neighbouring frames.'
    ]
  },
  history: [
    ['3D motion', '2027-01-02', '3D motion for four players', ['Made 3D videos and a viewer with photo-textured male and female figures and a 360° photographed course.', 'Recalculated the motion so that shoulders, elbows, wrists and collarbones stay within human range.', 'Rebuilt this site in Korean, English and Chinese.']],
    ['v0.2.3', '2026-12-17', 'Slow-motion support', ['Slow changes in brightness are no longer mistaken for a fade that cuts off the end of the swing.', 'The edge of an arm is no longer mistaken for the shaft.', 'A few blurred frames no longer make the shaft angle jump in slow-motion downswings. Tiger P8 impact improved from 495 to 490 (reference 491).']],
    ['v0.2.2', '2026-12-16', 'Shaft at the top of the backswing', ['A cap brim is no longer mistaken for the shaft when the wrists are detected near the head. The shaft angle at Ryu P5 went from 16° to 354° (actual value about 356°).']],
    ['v0.2.1', '2026-12-16', 'Better position rules and finish tracking', ['Cuts to a replay at the same location are detected and left out of the analysis.', 'P1 address is found by searching back from P2 for the last frame whose shaft angle is within 3° of the address angle.', 'P13 finish is the first frame where the grip speed relative to the hips drops below 12% of its follow-through peak.', 'Improved shaft tracking in the finish, when the hands are above the shoulders, and added a female reference swing (Haeran Ryu).']]
  ],
  limitH: 'Known limits',
  limit: 'The shaft at Ryu P13 is about 30° away from the visual reading, so Excel marks it yellow as an estimate. Rotation values are not corrected, because there is no ground truth to check them against.',
  screens: [
    'Home: recent analyses and quick start', 'Import: drop a video, check the area and section', 'Progress: eight-step progress, log and cancel', 'Results: P0–P13 list, overlay, metrics table and rotation chart',
    'Position correction: set the current frame as a position and recalculate', 'Compare: against the Nelly, Tiger and Aaron reference swings', 'Export: choose Excel, images, CSV or session', 'Settings: model and default output folder', 'A real analysis in the packaged build (PyInstaller)'
  ],
  screensNote: 'The program interface is currently in Korean.',
  install: {
    aH: 'Build the Windows installer', a: ['Install Python 3.12 64-bit and Inno Setup 6', 'Run <code>build_win\\build_windows.bat</code> to create <code>GSMA_Setup_0.2.3.exe</code>', 'After installing, open <b>GSMA</b> from the Start menu, drop in a video and start the analysis', 'Or right-click an mp4 in Explorer and choose the GSMA entry (an installer option)'],
    aNote: 'The Windows build and installation have not been checked on a PC yet, so there is no download link. The expected installed size is about 0.7–0.9 GB, estimated from the Linux build.',
    bH: 'Run from source', comment: 'desktop program', bNote: 'Main options: <code>--model heavy|full|lite</code>, <code>--roi</code> (area), <code>--range</code> (frames), <code>--slowmo</code> (factor), <code>--csv</code>'
  },
  scope: {
    doneH: 'Built and checked', done: ['Analysis engine and command line (<code>python -m gsma analyze</code>)', 'Desktop program: home, import, progress, results, position correction, compare, export, settings and batch analysis', '7 Excel sheets, 14 overlay images, saving and reopening sessions', 'A packaged build (PyInstaller) that ran a real analysis on Linux', '3D motion videos of four players and a browser 3D viewer'],
    todoH: 'Still to do', todo: ['The Windows installer script is ready, but it has not been built or installed on a Windows PC yet.', 'The program does not create 3D motion yet. The 3D on this site was made separately from the analysis data.', 'Left-handed swings and down-the-line videos are not supported yet.', 'There is no correction of single-camera rotation values and no manual editing of body points yet.'],
    ruleH: 'Scope and assumptions', rule: ['Right-handed, face-on video with one full swing. In split screens the front view is chosen automatically.', 'Handles real time (30 fps) and slow motion. The slow-motion factor is the time from takeaway to impact divided by 1.05 s, an assumed tour average.', 'Yellow cells in Excel are estimates: the shaft score was low, the arm was hard to see, or a fallback rule was used.']
  },
  footer: { back: 'Back to the tech profile', notice: 'The sample images show analysis results drawn over frames from publicly available swing videos of professional players. They are used only to demonstrate the technology.', credit: '3D figures: Microsoft Rocketbox (MIT) · Background: Poly Haven Lythwood Field (CC0) · 3D engine: three.js (MIT) · Fonts: Pretendard, Barlow Condensed, Noto Sans SC (OFL) · Icons: Lucide (ISC)' }
};
