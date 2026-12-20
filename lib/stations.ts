// Major Indian Railways stations with approximate coordinates. Used to understand
// station names in questions and to draw an approximate route when live route data
// is unavailable (demo mode, signed-out previews). Live routes come from RailKit.
export type Station = {
  code: string;
  name: string;
  lat: number;
  lon: number;
  aliases?: string[];
};

export const STATIONS: Station[] = [
  {
    code: "CSMT",
    name: "Mumbai CSMT",
    lat: 18.9402,
    lon: 72.8356,
    aliases: [
      "mumbai",
      "bombay",
      "cst",
      "vt",
      "victoria terminus",
      "chhatrapati shivaji maharaj terminus",
    ],
  },
  {
    code: "MMCT",
    name: "Mumbai Central",
    lat: 18.9696,
    lon: 72.8194,
    aliases: ["bombay central"],
  },
  { code: "DR", name: "Dadar", lat: 19.019, lon: 72.843 },
  {
    code: "LTT",
    name: "Lokmanya Tilak Terminus",
    lat: 19.069,
    lon: 72.89,
    aliases: ["kurla", "lokmanya tilak"],
  },
  {
    code: "BDTS",
    name: "Bandra Terminus",
    lat: 19.0626,
    lon: 72.841,
    aliases: ["bandra"],
  },
  { code: "TNA", name: "Thane", lat: 19.1863, lon: 72.9757 },
  { code: "KYN", name: "Kalyan", lat: 19.2361, lon: 73.1306 },
  { code: "KJT", name: "Karjat", lat: 18.9108, lon: 73.3236 },
  {
    code: "LNL",
    name: "Lonavala",
    lat: 18.7506,
    lon: 73.4072,
    aliases: ["lonavla"],
  },
  {
    code: "PUNE",
    name: "Pune",
    lat: 18.5285,
    lon: 73.8743,
    aliases: ["poona"],
  },
  { code: "DD", name: "Daund", lat: 18.4651, lon: 74.5826 },
  { code: "KSRA", name: "Kasara", lat: 19.646, lon: 73.4747 },
  { code: "IGP", name: "Igatpuri", lat: 19.6958, lon: 73.5626 },
  {
    code: "NK",
    name: "Nashik Road",
    lat: 19.947,
    lon: 73.842,
    aliases: ["nashik", "nasik", "nasik road"],
  },
  { code: "MMR", name: "Manmad", lat: 20.2531, lon: 74.4371 },
  { code: "JL", name: "Jalgaon", lat: 21.005, lon: 75.564 },
  {
    code: "BSL",
    name: "Bhusaval",
    lat: 21.0457,
    lon: 75.788,
    aliases: ["bhusawal"],
  },
  {
    code: "AWB",
    name: "Chhatrapati Sambhajinagar",
    lat: 19.8628,
    lon: 75.3105,
    aliases: ["aurangabad", "sambhajinagar"],
  },
  { code: "AK", name: "Akola", lat: 20.709, lon: 77.002 },
  { code: "NGP", name: "Nagpur", lat: 21.152, lon: 79.088 },
  {
    code: "SUR",
    name: "Solapur",
    lat: 17.664,
    lon: 75.893,
    aliases: ["sholapur"],
  },
  { code: "KOP", name: "Kolhapur", lat: 16.704, lon: 74.241 },
  {
    code: "MAO",
    name: "Madgaon",
    lat: 15.269,
    lon: 73.969,
    aliases: ["margao", "goa"],
  },
  {
    code: "ADI",
    name: "Ahmedabad",
    lat: 23.026,
    lon: 72.601,
    aliases: ["amdavad"],
  },
  {
    code: "BRC",
    name: "Vadodara",
    lat: 22.311,
    lon: 73.181,
    aliases: ["baroda"],
  },
  { code: "ST", name: "Surat", lat: 21.205, lon: 72.841 },
  { code: "RJT", name: "Rajkot", lat: 22.29, lon: 70.802 },
  {
    code: "NDLS",
    name: "New Delhi",
    lat: 28.643,
    lon: 77.219,
    aliases: ["delhi"],
  },
  {
    code: "DLI",
    name: "Old Delhi",
    lat: 28.661,
    lon: 77.228,
    aliases: ["delhi junction"],
  },
  {
    code: "NZM",
    name: "Hazrat Nizamuddin",
    lat: 28.588,
    lon: 77.254,
    aliases: ["nizamuddin"],
  },
  {
    code: "ANVT",
    name: "Anand Vihar Terminal",
    lat: 28.65,
    lon: 77.315,
    aliases: ["anand vihar"],
  },
  {
    code: "AGC",
    name: "Agra Cantt",
    lat: 27.158,
    lon: 77.989,
    aliases: ["agra"],
  },
  { code: "GWL", name: "Gwalior", lat: 26.216, lon: 78.181 },
  {
    code: "VGLJ",
    name: "Virangana Lakshmibai Jhansi",
    lat: 25.448,
    lon: 78.569,
    aliases: ["jhansi"],
  },
  { code: "BPL", name: "Bhopal", lat: 23.267, lon: 77.413 },
  { code: "ET", name: "Itarsi", lat: 22.611, lon: 77.762 },
  { code: "JBP", name: "Jabalpur", lat: 23.163, lon: 79.95 },
  { code: "KOTA", name: "Kota", lat: 25.182, lon: 75.838 },
  { code: "JP", name: "Jaipur", lat: 26.92, lon: 75.787 },
  { code: "JU", name: "Jodhpur", lat: 26.284, lon: 73.023 },
  { code: "ASR", name: "Amritsar", lat: 31.633, lon: 74.867 },
  {
    code: "UMB",
    name: "Ambala Cantt",
    lat: 30.337,
    lon: 76.836,
    aliases: ["ambala"],
  },
  { code: "CDG", name: "Chandigarh", lat: 30.7, lon: 76.82 },
  {
    code: "LKO",
    name: "Lucknow",
    lat: 26.832,
    lon: 80.923,
    aliases: ["charbagh"],
  },
  {
    code: "CNB",
    name: "Kanpur Central",
    lat: 26.454,
    lon: 80.351,
    aliases: ["kanpur"],
  },
  {
    code: "PRYJ",
    name: "Prayagraj",
    lat: 25.446,
    lon: 81.825,
    aliases: ["allahabad"],
  },
  {
    code: "BSB",
    name: "Varanasi",
    lat: 25.327,
    lon: 82.987,
    aliases: ["banaras", "benares", "kashi"],
  },
  {
    code: "DDU",
    name: "Pt. Deen Dayal Upadhyaya",
    lat: 25.28,
    lon: 83.119,
    aliases: ["mughalsarai", "ddu"],
  },
  { code: "PNBE", name: "Patna", lat: 25.603, lon: 85.137 },
  { code: "GKP", name: "Gorakhpur", lat: 26.759, lon: 83.383 },
  {
    code: "HWH",
    name: "Howrah",
    lat: 22.583,
    lon: 88.342,
    aliases: ["kolkata", "calcutta"],
  },
  { code: "SDAH", name: "Sealdah", lat: 22.568, lon: 88.371 },
  { code: "ASN", name: "Asansol", lat: 23.691, lon: 86.976 },
  { code: "DHN", name: "Dhanbad", lat: 23.792, lon: 86.429 },
  {
    code: "TATA",
    name: "Tatanagar",
    lat: 22.77,
    lon: 86.204,
    aliases: ["jamshedpur"],
  },
  { code: "RNC", name: "Ranchi", lat: 23.348, lon: 85.324 },
  { code: "BBS", name: "Bhubaneswar", lat: 20.268, lon: 85.843 },
  { code: "CTC", name: "Cuttack", lat: 20.467, lon: 85.893 },
  { code: "GHY", name: "Guwahati", lat: 26.182, lon: 91.751 },
  {
    code: "NJP",
    name: "New Jalpaiguri",
    lat: 26.683,
    lon: 88.443,
    aliases: ["siliguri"],
  },
  {
    code: "MAS",
    name: "Chennai Central",
    lat: 13.083,
    lon: 80.275,
    aliases: ["chennai", "madras"],
  },
  {
    code: "MS",
    name: "Chennai Egmore",
    lat: 13.078,
    lon: 80.261,
    aliases: ["egmore"],
  },
  {
    code: "SBC",
    name: "KSR Bengaluru",
    lat: 12.978,
    lon: 77.57,
    aliases: ["bengaluru", "bangalore", "majestic"],
  },
  {
    code: "YPR",
    name: "Yesvantpur",
    lat: 13.023,
    lon: 77.55,
    aliases: ["yeshwantpur"],
  },
  {
    code: "MYS",
    name: "Mysuru",
    lat: 12.316,
    lon: 76.646,
    aliases: ["mysore"],
  },
  {
    code: "HYB",
    name: "Hyderabad",
    lat: 17.392,
    lon: 78.468,
    aliases: ["nampally"],
  },
  { code: "SC", name: "Secunderabad", lat: 17.434, lon: 78.501 },
  { code: "KCG", name: "Kacheguda", lat: 17.389, lon: 78.499 },
  { code: "BZA", name: "Vijayawada", lat: 16.518, lon: 80.62 },
  {
    code: "VSKP",
    name: "Visakhapatnam",
    lat: 17.722,
    lon: 83.29,
    aliases: ["vizag"],
  },
  { code: "TPTY", name: "Tirupati", lat: 13.628, lon: 79.419 },
  { code: "GTL", name: "Guntakal", lat: 15.168, lon: 77.375 },
  {
    code: "UBL",
    name: "Hubballi",
    lat: 15.351,
    lon: 75.15,
    aliases: ["hubli"],
  },
  {
    code: "KLBG",
    name: "Kalaburagi",
    lat: 17.327,
    lon: 76.834,
    aliases: ["gulbarga"],
  },
  { code: "CBE", name: "Coimbatore", lat: 10.997, lon: 76.967 },
  { code: "SA", name: "Salem", lat: 11.671, lon: 78.112 },
  { code: "MDU", name: "Madurai", lat: 9.919, lon: 78.111 },
  {
    code: "KPD",
    name: "Katpadi",
    lat: 12.972,
    lon: 79.138,
    aliases: ["vellore"],
  },
  {
    code: "ERS",
    name: "Ernakulam",
    lat: 9.969,
    lon: 76.29,
    aliases: ["kochi", "cochin"],
  },
  {
    code: "TVC",
    name: "Thiruvananthapuram",
    lat: 8.488,
    lon: 76.952,
    aliases: ["trivandrum"],
  },
  {
    code: "MAQ",
    name: "Mangaluru Central",
    lat: 12.864,
    lon: 74.838,
    aliases: ["mangalore", "mangaluru"],
  },
];

const byCode = new Map(STATIONS.map((s) => [s.code, s]));

export const normalizeName = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(
      /\b(jn|jct|junction|station|railway|rly|terminus|terminal|cantt?)\b/g,
      " ",
    )
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function stationByCode(code: string): Station | undefined {
  return byCode.get(code.trim().toUpperCase());
}

/** Finds a known station by code, name or common alias. */
export function findStation(query: string): Station | undefined {
  const raw = query.trim();
  if (!raw) return undefined;
  const code = byCode.get(raw.toUpperCase());
  if (code) return code;
  const q = normalizeName(raw);
  if (q.length < 2) return undefined;
  const names = (s: Station) => [
    normalizeName(s.name),
    ...(s.aliases ?? []).map(normalizeName),
  ];
  return (
    STATIONS.find((s) => names(s).includes(q)) ??
    STATIONS.find((s) => names(s).some((n) => n.startsWith(q))) ??
    (q.length >= 4
      ? STATIONS.find((s) => names(s).some((n) => n.split(" ").includes(q)))
      : undefined)
  );
}

// Hand-placed waypoints for the demo journey so it follows the real line over the ghats.
export const DEMO_WAYPOINTS: Record<string, [number, number][]> = {
  "PUNE-KYN": [
    [18.5285, 73.8743],
    [18.5636, 73.841],
    [18.623, 73.803],
    [18.729, 73.678],
    [18.76, 73.556],
    [18.7506, 73.4072],
    [18.759, 73.378],
    [18.9108, 73.3236],
    [19.026, 73.319],
    [19.166, 73.239],
    [19.209, 73.186],
    [19.218, 73.163],
    [19.2361, 73.1306],
  ],
  "KYN-NK": [
    [19.2361, 73.1306],
    [19.295, 73.203],
    [19.44, 73.307],
    [19.58, 73.394],
    [19.646, 73.4747],
    [19.6958, 73.5626],
    [19.716, 73.626],
    [19.86, 73.76],
    [19.942, 73.822],
    [19.947, 73.842],
  ],
};
