// src/pages/LoginPage.jsx
import React, { useContext } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import GoogleLoginButton from '../components/GoogleLoginButton'; // Assuming you have a wrapper for styling
import { AuthContext } from '../App';

const LoginPage = () => {
    const { isAuthenticated } = useContext(AuthContext);
    const location = useLocation();

    if (isAuthenticated) {
        return <Navigate to={location.state?.from || '/'} replace />;
    }

    return (
        <GoogleLoginButton />
    );
};

export default LoginPage;
