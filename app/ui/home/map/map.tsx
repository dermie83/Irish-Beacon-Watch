'use client';

import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import L, { Map as LeafletMap } from 'leaflet';
import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css";
import "leaflet-defaulticon-compatibility";
import { LighthouseType } from "@/app/lib/definitions";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import styles from '@/app/lib/LighthouseMap.module.css';

export interface MapProps {
  lighthouses: Pick<
    LighthouseType,
    "id" | "name" | "latitude" | "longitude" | "coast" | "image_url" | "country"
  >[];
}

const defaultCenter = { lat: 53.4462988, lng: -7.5265753 };
const zoom = 7;

export default function LighthouseMap({ lighthouses = [] }: MapProps) {
  const router = useRouter();
  const mapRef = useRef<LeafletMap | null>(null);

  const handleMarkerDoubleClick = useCallback(
    (lighthouseName: string) => {
      router.push(`/home/lighthouse?page=1&query=${encodeURIComponent(lighthouseName)}`);
    },
    [router]
  );

  // Fit map bounds to all lighthouses on load
  useEffect(() => {
    const map = mapRef.current;
    if (!map || lighthouses.length === 0) return;

    const bounds = L.latLngBounds(lighthouses.map(l => [l.latitude, l.longitude]));
    map.fitBounds(bounds, { padding: [50, 50] });
  }, [lighthouses]);

  return (
    <div className="space-y-1">
      {/* Map container */}
      <div style={{ height: "500px", width: "100%" }}>
        <MapContainer
          ref={mapRef}
          center={defaultCenter}
          zoom={zoom}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MarkerClusterGroup
            chunkedLoading
            maxClusterRadius={40}
            showCoverageOnHover={false}
            iconCreateFunction={(cluster: any) => {
              const count = cluster.getChildCount();
              let size = "30px";
              if (count >= 10 && count < 50) size = "40px";
              else if (count >= 50) size = "50px";
              let bgColor = "#06b6d4";
              if (count >= 10 && count < 50) bgColor = "#3b82f6";
              else if (count >= 50) bgColor = "#ef4444";

              return L.divIcon({
                html: `<div style="background-color: ${bgColor}; color: white; width: ${size}; height: ${size}; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 2px solid white; font-weight: bold; font-size: ${parseInt(size)/2}px;">${count}</div>`,
                className: "",
                iconSize: L.point(parseInt(size), parseInt(size)),
              });
            }}
          >
            {lighthouses.map((lighthouse: any) => {
              const lighthouseIcon = L.divIcon({
                html: `<div style="width:32px; height:32px; text-align:center;"><img src='/lighthouses/lighthouseIcon.png' alt='Lighthouse' style='width:100%; height:100%; object-fit:cover;' /></div>`,
                className: "",
                iconSize: [32, 32],
                iconAnchor: [16, 32],
              });

              return (
                <Marker
                  key={lighthouse.id}
                  position={{ lat: lighthouse.latitude, lng: lighthouse.longitude }}
                  icon={lighthouseIcon}
                  draggable={false}
                  eventHandlers={{
                    click: (e) => e.originalEvent.stopPropagation(),
                    dblclick: () => handleMarkerDoubleClick(lighthouse.name),
                  }}
                >
                  <Popup>
                    <div className={styles.popup}>
                      <img className={styles.popupImage} src={lighthouse.image_url} alt={lighthouse.name} />
                      <div className={styles.popupName}>{lighthouse.name}</div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MarkerClusterGroup>
        </MapContainer>
      </div>
    </div>
  );
}
