'use client';

import dynamic from 'next/dynamic';

const MapEditor = dynamic(() => import('@/src/components/MapEditor/MapEditor'), {
    ssr: false,
    loading: () => (
        <div style={{
            height: '100vh',
            width: '100%',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            background: '#f8fafc',
            color: '#64748b'
        }}>
            Loading Maps Engine...
        </div>
    ),
});

export default function MapContainer() {
    return <MapEditor />;
}
