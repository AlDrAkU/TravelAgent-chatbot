import React from 'react';
import { BrowserRouter as Router, Routes, Route, NavLink } from 'react-router-dom';
import Banner from './components/Banner';
import HomePage from './components/Homepage';
import DestinationsPage from './components/DestinationsPage';
import DealsPage from './components/DealsPage';
import PartnersPage from './components/OurPartners';
import AboutUsPage from './components/AboutUs';
import ChatWidget from './components/ChatWidget';
import './App.css';
import './components/Banner.css';

const navLinkClass = ({ isActive }) => (isActive ? 'active' : undefined);

function App() {
  return (
    <Router>
      <div className="App">
        <Banner />
        <nav className="menu">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/destinations" className={navLinkClass}>
            Popular Destinations
          </NavLink>
          <NavLink to="/deals" className={navLinkClass}>
            Cheap Deals
          </NavLink>
          <NavLink to="/partners" className={navLinkClass}>
            Our Partners
          </NavLink>
          <NavLink to="/about" className={navLinkClass}>
            About Us
          </NavLink>
        </nav>
        <div className="content">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/destinations" element={<DestinationsPage />} />
            <Route path="/deals" element={<DealsPage />} />
            <Route path="/partners" element={<PartnersPage />} />
            <Route path="/about" element={<AboutUsPage />} />
          </Routes>
        </div>
        <ChatWidget />
      </div>
    </Router>
  );
}

export default App;
