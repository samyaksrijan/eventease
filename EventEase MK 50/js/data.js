/**
 * EventEase - Seed Data & Persistence Layer
 * College Event Management, Clubs, Registered Directory & Live Seat Telemetry
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'eventease_idt_hub_v2';

  const DEFAULT_CLUBS = [
    {
      id: 'club-iic',
      name: 'Innovation & Design Thinking Cell (IIC)',
      shortName: 'IIC - IDT Cell',
      category: 'IDT & Innovation',
      tagline: 'Empathize, prototype, and launch real-world campus & civic solutions.',
      venue: 'Design Thinking Studio, Block B',
      members: 185,
      founded: '2019',
      facultyAdvisor: 'Dr. Ramesh Babu (Dean - Innovation)',
      head: {
        name: 'Ananya Deshmukh',
        role: 'Student Innovation Lead',
        dept: 'CSE • 6th Sem',
        phone: '9845011234',
        email: 'ananya.iic@college.edu.in',
      },
      procedure: [
        'Form an interdisciplinary team of 3–5 students across branches.',
        'Submit a 1-page Problem Empathy Brief at the Block B Design Studio.',
        'Present low-fidelity wireframes or hardware mockups during Friday Mentorship.',
        'Receive IIC clearance & showcase slot at the Semester IDT Expo.',
      ],
    },
    {
      id: 'club-ieee',
      name: 'IEEE Campus Student Branch',
      shortName: 'IEEE Branch',
      category: 'Technical',
      tagline: 'Advancing technology through workshops, hackathons, and paper symposiums.',
      venue: 'Academic Seminar Hall A',
      members: 320,
      founded: '2008',
      facultyAdvisor: 'Prof. Kavitha S. (Dept. of ECE)',
      head: {
        name: 'Rohan Kulkarni',
        role: 'Branch Chair',
        dept: 'ECE • 7th Sem',
        phone: '9900144512',
        email: 'rohan.ieee@college.edu.in',
      },
      procedure: [
        'Apply via the IEEE onboarding drive at the start of odd/even semester.',
        'Choose a technical society track (Computer, Robotics, Signal Processing, WIE).',
        'Complete 1 mandatory hands-on workshop to activate voting & organizer rights.',
        'Propose new events using the Event Proposal SOP at least 14 days prior.',
      ],
    },
    {
      id: 'club-gdg',
      name: 'Campus Developer Club (GDG)',
      shortName: 'DevClub',
      category: 'Technical',
      tagline: 'Peer-to-peer developer community exploring Web, Cloud, Android & AI.',
      venue: 'CSE Seminar Hall, Block C',
      members: 410,
      founded: '2020',
      facultyAdvisor: 'Dr. Sunita Patil (Dept. of CSE)',
      head: {
        name: 'Meera Krishnan',
        role: 'Campus Organizer',
        dept: 'ISE • 6th Sem',
        phone: '9741288901',
        email: 'meera.dev@college.edu.in',
      },
      procedure: [
        'Verify your Student ID, registered 10-digit mobile, and college email via OTP.',
        'Attend the Study Jam kickoff or submit a GitHub project link for core team review.',
        'Coordinate with CSE Seminar Hall coordinator for speaker/demo logistics.',
        'Publish workshop passes with QR check-in enabled for attendance certificates.',
      ],
    },
    {
      id: 'club-robotics',
      name: 'Campus Robotics & Aero Club',
      shortName: 'RoboAero',
      category: 'Technical',
      tagline: 'Autonomous bots, drones, combat robotics, and Aero Design.',
      venue: 'Robotics & Fabrication Lab, Mech Block',
      members: 145,
      founded: '2015',
      facultyAdvisor: 'Prof. Vikram Hegde (Dept. of Mechanical)',
      head: {
        name: 'Karthik Gowda',
        role: 'Club Captain',
        dept: 'MECH • 7th Sem',
        phone: '9886123098',
        email: 'karthik.aero@college.edu.in',
      },
      procedure: [
        'Complete the Lab Safety & Soldering orientation in the Mechanical Block.',
        'Join one subsystem: Embedded Control, CAD/3D Printing, or Avionics.',
        'Book lab slots via the Club Captain and log component checkouts.',
        'Compete in internal RoboTrials before representing the college at national fests.',
      ],
    },
    {
      id: 'club-aakriti',
      name: 'Aakriti Cultural & Fine Arts Forum',
      shortName: 'Aakriti',
      category: 'Cultural',
      tagline: 'Music, dance, theatre, photography, and the heartbeat of annual cultural fests.',
      venue: 'Main Auditorium',
      members: 275,
      founded: '2011',
      facultyAdvisor: 'Prof. Deepa Nair (Dept. of Humanities)',
      head: {
        name: 'Shreya Rao',
        role: 'Cultural Secretary',
        dept: 'AI&ML • 5th Sem',
        phone: '9611577430',
        email: 'shreya.aakriti@college.edu.in',
      },
      procedure: [
        'Register for seasonal auditions using OTP verification on EventEase.',
        'Present a 2-minute live performance or portfolio at the Auditorium green room.',
        'Attend evening rehearsals (4:30 PM – 6:30 PM) post-classes with ID card.',
        'Submit stage & audio cue sheets 72 hours before any campus showcase.',
      ],
    },
    {
      id: 'club-rotaract',
      name: 'Campus Rotaract & Social Club',
      shortName: 'Rotaract',
      category: 'Social & Literary',
      tagline: 'Community service, sustainability drives, blood donation, and leadership.',
      venue: 'Heritage Quadrangle',
      members: 210,
      founded: '2013',
      facultyAdvisor: 'Prof. Arvind Bhat (Dept. of Civil)',
      head: {
        name: 'Siddharth Menon',
        role: 'Club President',
        dept: 'CIVIL • 6th Sem',
        phone: '9739055120',
        email: 'siddharth.rotaract@college.edu.in',
      },
      procedure: [
        'Sign up for any campus outreach drive and verify your student credentials.',
        'Complete 10 community service hours for official Rotaract induction.',
        'Coordinate with district volunteers for off-campus permissions.',
        'Log volunteer attendance at the Heritage Quadrangle via QR scan.',
      ],
    },
  ];

  const DEFAULT_EVENTS = [
    {
      id: 'evt-idt-expo',
      title: 'Ideathon & IDT Prototype Showcase 2026',
      clubId: 'club-iic',
      category: 'IDT & Innovation',
      date: '2026-12-28',
      time: '09:30 AM – 04:30 PM',
      venue: 'Main Auditorium',
      status: 'Open',
      capacity: 60,
      description:
        'Flagship Innovation & Design Thinking (IDT) exhibition where engineering teams present working prototypes solving campus, healthcare, and urban mobility problems.',
      head: {
        name: 'Ananya Deshmukh',
        role: 'Lead IDT Coordinator',
        dept: 'CSE • 6th Sem',
        phone: '9845011234',
        email: 'ananya.iic@college.edu.in',
      },
      coHead: {
        name: 'Pranav Sharma',
        role: 'Jury & Stall Manager',
        dept: 'ISE • 5th Sem',
      },
      procedures: [
        'Register online with your Student ID, registered 10-digit mobile, and college email.',
        'Verify your identity using the 6-digit OTP sent exclusively to your registered contact.',
        'Report at the Auditorium Lobby by 09:00 AM for QR gate scanning & stall allocation.',
        'Deliver a 5-minute pitch + live demo to the Innovation & Design Thinking Jury panel.',
      ],
    },
    {
      id: 'evt-hackfest',
      title: 'Campus HackFest 5.0 — 24-Hour Hackathon',
      clubId: 'club-gdg',
      category: 'Technical',
      date: '2026-12-30',
      time: '10:00 AM (24 Hrs)',
      venue: 'CSE Seminar Hall, Block C',
      status: 'Filling Fast',
      capacity: 50,
      description:
        'Build full-stack, AI, or FinTech solutions in 24 hours with industry mentors. Includes midnight snacks, cloud credits, and ₹50,000 prize pool.',
      head: {
        name: 'Meera Krishnan',
        role: 'Hackathon Lead',
        dept: 'ISE • 6th Sem',
        phone: '9741288901',
        email: 'meera.dev@college.edu.in',
      },
      coHead: {
        name: 'Aditya Verma',
        role: 'Infra & Judging Head',
        dept: 'CSE • 7th Sem',
      },
      procedures: [
        'Each participant must register individually and verify via OTP for gate entry.',
        'Present your QR E-Ticket + College ID Card at Block C Check-in Desk.',
        'Push initial commit to your team GitHub repo before 12:30 PM on Day 1.',
        'Survive 2 mentor evaluation rounds and present top-10 finals in the Auditorium.',
      ],
    },
    {
      id: 'evt-robowars',
      title: 'RoboRush: Line Follower & Mini RoboWars',
      clubId: 'club-robotics',
      category: 'Technical',
      date: '2027-01-04',
      time: '10:30 AM – 05:00 PM',
      venue: 'Central Quadrangle Arena',
      status: 'Open',
      capacity: 40,
      description:
        'High-voltage robotics showdown featuring autonomous PID line followers and 8kg combat bots battling inside the polycarbonate campus arena.',
      head: {
        name: 'Karthik Gowda',
        role: 'Arena & Safety Head',
        dept: 'MECH • 7th Sem',
        phone: '9886123098',
        email: 'karthik.aero@college.edu.in',
      },
      coHead: {
        name: 'Nikhil Rao',
        role: 'Track Timing Lead',
        dept: 'ECE • 6th Sem',
      },
      procedures: [
        'Register team captain with OTP verification to generate the Arena QR Pass.',
        'Bring bot for weight (≤8kg) and LiPo battery safety inspection at 09:45 AM.',
        'Scan QR code at Pit Table #1 to receive match fixtures and track slot.',
        'Follow referee whistle commands; wireless kill-switch check is mandatory.',
      ],
    },
    {
      id: 'evt-ieee-genai',
      title: 'Edge AI & Embedded Systems Bootcamp',
      clubId: 'club-ieee',
      category: 'Technical',
      date: '2027-01-07',
      time: '02:00 PM – 05:30 PM',
      venue: 'Academic Seminar Hall A',
      status: 'Open',
      capacity: 45,
      description:
        'Practical workshop on deploying quantized TinyML vision models on ESP32-S3 and Raspberry Pi boards, led by IEEE senior mentors.',
      head: {
        name: 'Rohan Kulkarni',
        role: 'Workshop Chair',
        dept: 'ECE • 7th Sem',
        phone: '9900144512',
        email: 'rohan.ieee@college.edu.in',
      },
      coHead: {
        name: 'Divya Shenoy',
        role: 'Hardware Kit Lead',
        dept: 'EEE • 6th Sem',
      },
      procedures: [
        'Complete OTP-verified registration to reserve one shared hardware kit.',
        'Bring a laptop with VS Code or Arduino IDE pre-installed.',
        'Scan your QR ticket at the Seminar Hall A entrance to collect the kit.',
        'Submit the live sensor demo screenshot to unlock your IEEE E-Certificate.',
      ],
    },
    {
      id: 'evt-kalotsava',
      title: 'Kalotsava — Winter Cultural Night & Auditions',
      clubId: 'club-aakriti',
      category: 'Cultural',
      date: '2027-01-10',
      time: '04:00 PM – 08:30 PM',
      venue: 'Main Auditorium',
      status: 'Filling Fast',
      capacity: 80,
      description:
        'Acoustic bands, classical & western dance crews, beatboxing, and street play showcase building up to the Annual Cultural Fest.',
      head: {
        name: 'Shreya Rao',
        role: 'Cultural Event Head',
        dept: 'AI&ML • 5th Sem',
        phone: '9611577430',
        email: 'shreya.aakriti@college.edu.in',
      },
      coHead: {
        name: 'Varun Iyer',
        role: 'Backstage & Sound Lead',
        dept: 'CSE • 5th Sem',
      },
      procedures: [
        'Book your audience or performer pass with OTP verification (1 pass per Student ID).',
        'Performers must upload backing tracks 48 hours prior at the Aakriti desk.',
        'Present your QR Pass at Auditorium Gate A starting 03:30 PM.',
        'Maintain campus auditorium discipline; entry closes 15 minutes after curtain-up.',
      ],
    },
    {
      id: 'evt-green-drive',
      title: 'Zero-Waste & Green Campus Sustainability Walk',
      clubId: 'club-rotaract',
      category: 'Social & Literary',
      date: '2027-01-14',
      time: '07:30 AM – 11:30 AM',
      venue: 'Heritage Quadrangle',
      status: 'Upcoming',
      capacity: 50,
      description:
        'Morning plogging drive, campus e-waste collection booth, and sustainability pledge organized with student volunteers.',
      head: {
        name: 'Siddharth Menon',
        role: 'Drive Coordinator',
        dept: 'CIVIL • 6th Sem',
        phone: '9739055120',
        email: 'siddharth.rotaract@college.edu.in',
      },
      coHead: {
        name: 'Sneha Murthy',
        role: 'Volunteer Lead',
        dept: 'BT • 4th Sem',
      },
      procedures: [
        'Register with OTP to claim a reusable cloth tote, gloves, and refreshments.',
        'Assemble at Heritage Quadrangle steps at 07:15 AM sharp.',
        'Scan your QR Ticket at the Rotaract booth for activity point logging.',
        'Deposit sorted recyclables at the Block B collection station before wrap-up.',
      ],
    },
  ];

  const DEFAULT_PROCEDURES = [
    {
      id: 'proc-student-reg',
      title: 'Student Registration & Strict OTP + QR Pass Procedure',
      audience: 'For All Students',
      badge: 'Registration SOP',
      steps: [
        {
          title: 'Select Event & Check Live Seat Availability',
          detail: 'Browse Events or Live Seats to view real-time filled seats, remaining slots, venue, and event head contacts.',
        },
        {
          title: 'Provide Registered 10-Digit Mobile & College Email',
          detail: 'Enter your valid 10-digit registered mobile number and official college email ID (.edu.in / .edu). Gmail and invalid numbers are blocked.',
        },
        {
          title: 'Complete 6-Digit OTP Verification',
          detail: 'Choose Mobile or College Email for OTP delivery, inspect the 6-digit verification code, and verify within 120 seconds.',
        },
        {
          title: 'Receive QR E-Ticket & Live Seat Assignment',
          detail: 'Your seat number is locked immediately in Live Seat Stats. Download the PNG E-Pass and scan at the venue gate.',
        },
      ],
    },
    {
      id: 'proc-host-event',
      title: 'How to Propose & Publish a Club Event',
      audience: 'For Club Heads & Organizers',
      badge: 'Organizer SOP',
      steps: [
        {
          title: 'Prepare Event Proposal & Budget',
          detail: 'Finalize date, venue preference (Main Auditorium, Seminar Hall A, Design Studio), and faculty advisor sign-off.',
        },
        {
          title: 'Book Campus Venue & Clearance',
          detail: 'Submit the venue requisition form to the Student Affairs office at least 10 working days in advance.',
        },
        {
          title: 'Publish Event on EventEase',
          detail: 'Use the "+ Add Event" button in the top bar to enter event details, assign Event Heads, and define participation steps.',
        },
        {
          title: 'Track Live Seats & Verify Attendees via QR',
          detail: 'Monitor live filled seats in the Live Seats tab and use "Verify QR" at the gate to check in attendees.',
        },
      ],
    },
    {
      id: 'proc-new-club',
      title: 'Starting & Onboarding a New Student Club',
      audience: 'For Founding Student Leads',
      badge: 'Club Charter SOP',
      steps: [
        {
          title: 'Gather Founding Members & Charter',
          detail: 'Draft the club mission, annual calendar, and collect at least 15 interested student IDs across departments.',
        },
        {
          title: 'Nominate a Faculty Advisor',
          detail: 'Obtain consent from a college faculty mentor who will oversee safety, lab access, and semester budget approvals.',
        },
        {
          title: 'Register Club on EventEase',
          detail: 'Click "+ Add Club" to publish your club profile, Club Head contacts, and joining procedure for students.',
        },
      ],
    },
    {
      id: 'proc-idt-framework',
      title: 'IDT Design Thinking Process Behind EventEase',
      audience: 'IDT Project Evaluation',
      badge: 'IDT Methodology',
      steps: [
        {
          title: 'Empathize & Define',
          detail: 'Students missed campus events due to scattered messages, fake Gmail entries in Google Forms, and zero visibility into remaining seats.',
        },
        {
          title: 'Ideate & Prototype',
          detail: 'Centralized portal uniting Events, Clubs, Event Heads, Live Seat Telemetry, strict Registered-Contact OTP, and QR E-Tickets.',
        },
        {
          title: 'Test & Iterate',
          detail: 'Real-time seat tracking shows exactly who filled each seat, while QR verification speeds up auditorium entry.',
        },
      ],
    },
  ];

  // Pre-registered campus contacts (valid 10-digit Indian mobile numbers + official college emails)
  const DEFAULT_REGISTERED_STUDENTS = [
    { studentId: 'CS24018', name: 'Aarav Sharma', dept: 'CSE • 5th Sem', mobile: '9845099812', email: 'aarav.cs24@college.edu.in' },
    { studentId: 'IS24027', name: 'Diya Nair', dept: 'ISE • 5th Sem', mobile: '9880123456', email: 'diya.is24@college.edu.in' },
    { studentId: 'EC23041', name: 'Vikram Aditya', dept: 'ECE • 7th Sem', mobile: '9900112233', email: 'vikram.ec23@college.edu.in' },
    { studentId: 'AI24012', name: 'Neha Kulkarni', dept: 'AI&ML • 5th Sem', mobile: '9741055678', email: 'neha.ai24@college.edu.in' },
    { studentId: 'CS23064', name: 'Rohan Hegde', dept: 'CSE • 7th Sem', mobile: '9845012345', email: 'rohan.cs23@college.edu.in' },
    { studentId: 'ME24009', name: 'Sanjay Gowda', dept: 'MECH • 5th Sem', mobile: '9611234567', email: 'sanjay.me24@college.edu.in' },
    { studentId: 'EE23033', name: 'Pooja Bhat', dept: 'EEE • 7th Sem', mobile: '9739088776', email: 'pooja.ee23@college.edu.in' },
    { studentId: 'CV24015', name: 'Karan Menon', dept: 'CIVIL • 5th Sem', mobile: '9980543210', email: 'karan.cv24@college.edu.in' },
    { studentId: 'CS25008', name: 'Ishita Verma', dept: 'CSE • 3rd Sem', mobile: '9886077889', email: 'ishita.cs25@college.edu.in' },
    { studentId: 'IS25019', name: 'Tanmay Joshi', dept: 'ISE • 3rd Sem', mobile: '9742066554', email: 'tanmay.is25@college.edu.in' },
    { studentId: 'EC24052', name: 'Shruti Rao', dept: 'ECE • 5th Sem', mobile: '9844033221', email: 'shruti.ec24@college.edu.in' },
    { studentId: 'AI25004', name: 'Aditi Shetty', dept: 'AI&ML • 3rd Sem', mobile: '9901299012', email: 'aditi.ai25@college.edu.in' },
  ];

  // Pre-seeded tickets so every filled seat has full attendee details visible immediately
  const DEFAULT_TICKETS = [
    {
      ticketId: 'EVT-2026-1042',
      eventId: 'evt-idt-expo',
      studentName: 'Aarav Sharma',
      studentId: 'CS24018',
      dept: 'CSE • 5th Sem',
      mobile: '9845099812',
      email: 'aarav.cs24@college.edu.in',
      otpChannel: 'mobile',
      otpVerified: true,
      checkedIn: true,
      issuedAt: '2026-12-19T11:20:00+05:30',
    },
    {
      ticketId: 'EVT-2026-1089',
      eventId: 'evt-idt-expo',
      studentName: 'Diya Nair',
      studentId: 'IS24027',
      dept: 'ISE • 5th Sem',
      mobile: '9880123456',
      email: 'diya.is24@college.edu.in',
      otpChannel: 'email',
      otpVerified: true,
      checkedIn: false,
      issuedAt: '2026-12-19T14:05:00+05:30',
    },
    {
      ticketId: 'EVT-2026-1124',
      eventId: 'evt-idt-expo',
      studentName: 'Neha Kulkarni',
      studentId: 'AI24012',
      dept: 'AI&ML • 5th Sem',
      mobile: '9741055678',
      email: 'neha.ai24@college.edu.in',
      otpChannel: 'mobile',
      otpVerified: true,
      checkedIn: false,
      issuedAt: '2026-12-20T09:40:00+05:30',
    },
    {
      ticketId: 'EVT-2026-2015',
      eventId: 'evt-hackfest',
      studentName: 'Rohan Hegde',
      studentId: 'CS23064',
      dept: 'CSE • 7th Sem',
      mobile: '9845012345',
      email: 'rohan.cs23@college.edu.in',
      otpChannel: 'mobile',
      otpVerified: true,
      checkedIn: true,
      issuedAt: '2026-12-20T10:15:00+05:30',
    },
    {
      ticketId: 'EVT-2026-2078',
      eventId: 'evt-hackfest',
      studentName: 'Ishita Verma',
      studentId: 'CS25008',
      dept: 'CSE • 3rd Sem',
      mobile: '9886077889',
      email: 'ishita.cs25@college.edu.in',
      otpChannel: 'email',
      otpVerified: true,
      checkedIn: false,
      issuedAt: '2026-12-20T15:30:00+05:30',
    },
    {
      ticketId: 'EVT-2026-2104',
      eventId: 'evt-hackfest',
      studentName: 'Tanmay Joshi',
      studentId: 'IS25019',
      dept: 'ISE • 3rd Sem',
      mobile: '9742066554',
      email: 'tanmay.is25@college.edu.in',
      otpChannel: 'mobile',
      otpVerified: true,
      checkedIn: false,
      issuedAt: '2026-12-21T10:05:00+05:30',
    },
    {
      ticketId: 'EVT-2026-3041',
      eventId: 'evt-robowars',
      studentName: 'Sanjay Gowda',
      studentId: 'ME24009',
      dept: 'MECH • 5th Sem',
      mobile: '9611234567',
      email: 'sanjay.me24@college.edu.in',
      otpChannel: 'mobile',
      otpVerified: true,
      checkedIn: false,
      issuedAt: '2026-12-20T12:00:00+05:30',
    },
    {
      ticketId: 'EVT-2026-3092',
      eventId: 'evt-robowars',
      studentName: 'Vikram Aditya',
      studentId: 'EC23041',
      dept: 'ECE • 7th Sem',
      mobile: '9900112233',
      email: 'vikram.ec23@college.edu.in',
      otpChannel: 'email',
      otpVerified: true,
      checkedIn: true,
      issuedAt: '2026-12-21T11:10:00+05:30',
    },
    {
      ticketId: 'EVT-2026-4018',
      eventId: 'evt-ieee-genai',
      studentName: 'Pooja Bhat',
      studentId: 'EE23033',
      dept: 'EEE • 7th Sem',
      mobile: '9739088776',
      email: 'pooja.ee23@college.edu.in',
      otpChannel: 'mobile',
      otpVerified: true,
      checkedIn: false,
      issuedAt: '2026-12-20T16:45:00+05:30',
    },
    {
      ticketId: 'EVT-2026-4063',
      eventId: 'evt-ieee-genai',
      studentName: 'Shruti Rao',
      studentId: 'EC24052',
      dept: 'ECE • 5th Sem',
      mobile: '9844033221',
      email: 'shruti.ec24@college.edu.in',
      otpChannel: 'email',
      otpVerified: true,
      checkedIn: false,
      issuedAt: '2026-12-21T12:25:00+05:30',
    },
    {
      ticketId: 'EVT-2026-5011',
      eventId: 'evt-kalotsava',
      studentName: 'Aditi Shetty',
      studentId: 'AI25004',
      dept: 'AI&ML • 3rd Sem',
      mobile: '9901299012',
      email: 'aditi.ai25@college.edu.in',
      otpChannel: 'mobile',
      otpVerified: true,
      checkedIn: false,
      issuedAt: '2026-12-21T13:15:00+05:30',
    },
    {
      ticketId: 'EVT-2026-6009',
      eventId: 'evt-green-drive',
      studentName: 'Karan Menon',
      studentId: 'CV24015',
      dept: 'CIVIL • 5th Sem',
      mobile: '9980543210',
      email: 'karan.cv24@college.edu.in',
      otpChannel: 'mobile',
      otpVerified: true,
      checkedIn: false,
      issuedAt: '2026-12-21T14:50:00+05:30',
    },
  ];

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createInitialState() {
    return {
      clubs: clone(DEFAULT_CLUBS),
      events: clone(DEFAULT_EVENTS),
      procedures: clone(DEFAULT_PROCEDURES),
      registeredStudents: clone(DEFAULT_REGISTERED_STUDENTS),
      tickets: clone(DEFAULT_TICKETS),
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const init = createInitialState();
        saveState(init);
        return init;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.clubs) || !Array.isArray(parsed.events)) {
        throw new Error('Corrupt state');
      }
      if (!Array.isArray(parsed.procedures)) parsed.procedures = clone(DEFAULT_PROCEDURES);
      if (!Array.isArray(parsed.registeredStudents)) parsed.registeredStudents = clone(DEFAULT_REGISTERED_STUDENTS);
      if (!Array.isArray(parsed.tickets)) parsed.tickets = clone(DEFAULT_TICKETS);
      return parsed;
    } catch (_) {
      const init = createInitialState();
      saveState(init);
      return init;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore storage quota errors in restricted modes
    }
  }

  function resetState() {
    const init = createInitialState();
    saveState(init);
    return init;
  }

  global.EVENTEASE_DATA = {
    loadState,
    saveState,
    resetState,
  };
})(window);
