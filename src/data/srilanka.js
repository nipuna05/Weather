// Extra Sri Lankan towns so every province has several tracked places. [province, city, lat, lon]
const R = [
['Western','Negombo',7.21,79.84],['Western','Gampaha',7.09,79.99],['Western','Kalutara',6.58,79.96],['Western','Sri Jayawardenepura Kotte',6.9,79.92],['Western','Moratuwa',6.77,79.88],
['Central','Nuwara Eliya',6.97,80.77],['Central','Matale',7.47,80.62],
['Southern','Matara',5.95,80.55],['Southern','Hambantota',6.12,81.12],
['Northern','Kilinochchi',9.4,80.4],['Northern','Mannar',8.98,79.91],
['Eastern','Trincomalee',8.57,81.23],['Eastern','Batticaloa',7.71,81.69],['Eastern','Ampara',7.3,81.67],
['North Western','Kurunegala',7.49,80.36],['North Western','Puttalam',8.04,79.83],
['North Central','Anuradhapura',8.31,80.4],['North Central','Polonnaruwa',7.94,81.0],
['Uva','Badulla',6.99,81.06],['Uva','Bandarawela',6.83,80.99],
['Sabaragamuwa','Ratnapura',6.68,80.4],['Sabaragamuwa','Kegalle',7.25,80.35],
]
export const SRI_LANKA = R.map(([state, city, lat, lon]) => ({
  id: `${city}|Sri Lanka`, continent: 'Asia', region: 'South Asia', country: 'Sri Lanka', state, city, lat, lon,
}))
