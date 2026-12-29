import { sql } from '@vercel/postgres';
import { LighthouseType } from './definitions';


export async function fetchAllLighthouses() {
  try {
    const data = await sql<LighthouseType>
    `SELECT 
            l.id,
            l.name,
            l.latitude,
            l.longitude,
            l.abovewater,
            l.towerheight,
            l.range_w,
            l.range_r,
            l.coast,
            l.constructed,
            l.currentdate,
            (l.currentdate - l.constructed)/365 AS "age",
            l.image_url,
            l.country_id,
            c.name AS country,
            c.latitude AS country_latitude,
            c.longitude AS country_longitude

    FROM lighthouse l
    LEFT JOIN country c ON l.country_id = c.id;`;
    return data.rows;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch lighthouse location data.');
  }
}

const ITEMS_PER_PAGE = 5;
export async function fetchLighthouses(
  currentPage: number,
  query: string,
) {
  const offset = (currentPage - 1) * ITEMS_PER_PAGE;
  try {
    const data = await sql<LighthouseType>
    ` SELECT 
      l.id,
      l.name,
      l.latitude,
      l.longitude,
      l.abovewater,
      l.towerheight,
      l.range_w,
      l.range_r,
      l.coast,
      l.constructed,
      l.currentdate,
      l.image_url,
      l.country_id,
      c.name AS country,
      c.latitude AS country_latitude,
      c.longitude AS country_longitude
    FROM lighthouse l
    LEFT JOIN country c ON l.country_id = c.id
    WHERE
        l.name ILIKE ${`%${query}%`}
        ORDER BY l.name
        LIMIT ${ITEMS_PER_PAGE} OFFSET ${offset}`;
    return data.rows;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch lighthouse location data.');
  }
}

export async function fetchLighthousePages(
  query: string,
) {
  try {
    const data = await sql`SELECT COUNT(*)
     FROM lighthouse
     WHERE
        lighthouse.name ILIKE ${`%${query}%`}
         LIMIT ${ITEMS_PER_PAGE}`;
     const totalPages = Math.ceil(Number(data.rows[0].count) / ITEMS_PER_PAGE);
    return totalPages;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch total number of invoices.');
  }
}