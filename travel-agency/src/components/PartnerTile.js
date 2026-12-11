import React from 'react';
import { Link } from 'react-router-dom';
import { safeImageUrl, safeInternalPath } from '../utils/url';
import './Tile.css';

const PartnerTile = ({ link, imageUrl, title, price }) => {
  return (
    <div className="tile">
      <Link to={safeInternalPath(link)}>
        <img
          src={safeImageUrl(imageUrl)}
          alt={title || ''}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
        <p>{title}</p>
      </Link>
      <span className="price">{price}</span>
    </div>
  );
};

export default PartnerTile;
