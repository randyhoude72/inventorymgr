// src/pages/LandingPage.jsx
import React from 'react';
import { getSafeExternalUrl } from '../api/configValidation';
import { useOrgConfig } from '../context/OrgConfigContext';

const LandingPage = () => {
    const { orgInfo, isLoading, error } = useOrgConfig();

    if (error) {
        return <div className="page-content" role="alert">Unable to load organization information.</div>;
    }

    if (isLoading || !orgInfo) {
        return <div className="page-content">Loading...</div>;
    }

    const informationLinks = orgInfo.informationLinks || [];

    return (
        <main className="page-content landing-container" style={{ padding: '20px' }}>
            <h1><img src={`${import.meta.env.BASE_URL}logo192.png`} alt="" style={{ height: '48px', width: '48px' }} />{orgInfo.name}</h1>
            <h2>{orgInfo.type}</h2>
            <p>{orgInfo.location}</p>

            <h3>Information Links</h3>
            {informationLinks.length === 0 ? (
                <p>No information links are configured.</p>
            ) : (
                <ul>
                    {informationLinks.map((link) => {
                        const safeUrl = getSafeExternalUrl(link.url);

                        return (
                            <li key={`${link.name}-${link.url}`}>
                                {safeUrl ? (
                                    <a href={safeUrl} target="_blank" rel="noopener noreferrer">
                                        {link.name}
                                    </a>
                                ) : (
                                    <span>{link.name} (invalid link URL)</span>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </main>
    );
};

export default LandingPage;
