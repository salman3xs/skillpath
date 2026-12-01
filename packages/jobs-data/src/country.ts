// Only needs to be reliable for the countries people select; unknown places stay null.

const places: [string, RegExp][] = [
  [
    "IN",
    /\b(india|bengaluru|bangalore|mumbai|navi mumbai|thane|new delhi|delhi|ncr|gurugram|gurgaon|noida|hyderabad|chennai|pune|kolkata|ahmedabad|jaipur|kochi|cochin|indore|chandigarh|lucknow|nagpur|coimbatore|surat|vadodara|bhubaneswar|patna|visakhapatnam|mysuru|mysore|goa|thiruvananthapuram|trivandrum|mohali|faridabad|ghaziabad|nashik|aurangabad|raipur|ranchi|guwahati|kanpur|bhopal|ludhiana|madurai|vijayawada|karnataka|maharashtra|tamil nadu|telangana|gujarat|haryana|kerala|rajasthan|uttar pradesh|west bengal)\b/i,
  ],
  ["US", /\b(united states|usa|u\.s\.|new york|san francisco|seattle|boston|chicago|austin)\b/i],
  ["GB", /\b(united kingdom|london|england|scotland)\b/i],
  ["CA", /\b(canada|toronto|vancouver|montreal)\b/i],
  ["SG", /\bsingapore\b/i],
  ["AE", /\b(united arab emirates|uae|dubai|abu dhabi)\b/i],
  ["DE", /\b(germany|berlin|munich)\b/i],
  ["AU", /\b(australia|sydney|melbourne)\b/i],
];

/**
 * The country of a posting. A posting open in several places counts as the preferred country
 * if any of them is there.
 */
export function detectCountry(
  locations: (string | null | undefined)[],
  preferred = "IN",
): string | null {
  const found: string[] = [];
  for (const location of locations) {
    if (!location) continue;
    for (const [code, pattern] of places) if (pattern.test(location)) found.push(code);
  }
  return found.includes(preferred) ? preferred : (found[0] ?? null);
}
