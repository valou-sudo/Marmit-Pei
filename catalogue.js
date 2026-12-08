
'use strict';

const PRODUCT_CATALOGUE = [

    // FRIGO - BOF ET PRODUITS LAITIERS

    ['Œufs', 'frigo', 'BOF et produits laitiers', 'pièce'],
    ['Beurre', 'frigo', 'BOF et produits laitiers', 'g'],
    ['Margarine', 'frigo', 'BOF et produits laitiers', 'g'],
    ['Lait', 'frigo', 'BOF et produits laitiers', 'L'],
    ['Crème fraîche', 'frigo', 'BOF et produits laitiers', 'cl'],
    ['Yaourt', 'frigo', 'BOF et produits laitiers', 'pièce'],
    ['Fromage blanc', 'frigo', 'BOF et produits laitiers', 'g'],
    ['Emmental', 'frigo', 'BOF et produits laitiers', 'g'],
    ['Fromage râpé', 'frigo', 'BOF et produits laitiers', 'g'],
    ['Mozzarella', 'frigo', 'BOF et produits laitiers', 'g'],
    ['Camembert', 'frigo', 'BOF et produits laitiers', 'pièce'],
    ['Fromage de chèvre', 'frigo', 'BOF et produits laitiers', 'g'],

    // FRUITS ET LÉGUMES

    ['Tomate', 'frigo', 'Fruits et légumes', 'kg'],
    ['Carotte', 'frigo', 'Fruits et légumes', 'kg'],
    ['Salade', 'frigo', 'Fruits et légumes', 'pièce'],
    ['Concombre', 'frigo', 'Fruits et légumes', 'pièce'],
    ['Courgette', 'frigo', 'Fruits et légumes', 'kg'],
    ['Chouchou', 'frigo', 'Fruits et légumes', 'kg'],
    ['Aubergine', 'frigo', 'Fruits et légumes', 'kg'],
    ['Poivron', 'frigo', 'Fruits et légumes', 'kg'],
    ['Brèdes', 'frigo', 'Fruits et légumes', 'botte'],
    ['Brèdes chouchou', 'frigo', 'Fruits et légumes', 'botte'],
    ['Brèdes mafane', 'frigo', 'Fruits et légumes', 'botte'],
    ['Brèdes chinois', 'frigo', 'Fruits et légumes', 'botte'],
    ['Gingembre', 'frigo', 'Fruits et légumes', 'g'],
    ['Combava', 'frigo', 'Fruits et légumes', 'pièce'],
    ['Piment', 'frigo', 'Fruits et légumes', 'g'],
    ['Citron', 'frigo', 'Fruits et légumes', 'pièce'],
    ['Mangue', 'frigo', 'Fruits et légumes', 'kg'],
    ['Ananas', 'frigo', 'Fruits et légumes', 'pièce'],
    ['Papaye', 'frigo', 'Fruits et légumes', 'pièce'],
    ['Letchis', 'frigo', 'Fruits et légumes', 'kg'],
    ['Coriandre', 'frigo', 'Fruits et légumes', 'botte'],
    ['Oignons verts', 'frigo', 'Fruits et légumes', 'botte'],

    // VIANDES ET VOLAILLES

    ['Poulet entier', 'frigo', 'Viandes et volailles', 'kg'],
    ['Blanc de poulet', 'frigo', 'Viandes et volailles', 'kg'],
    ['Cuisses de poulet', 'frigo', 'Viandes et volailles', 'kg'],
    ['Bœuf', 'frigo', 'Viandes et volailles', 'kg'],
    ['Bœuf haché', 'frigo', 'Viandes et volailles', 'kg'],
    ['Porc', 'frigo', 'Viandes et volailles', 'kg'],
    ['Dinde', 'frigo', 'Viandes et volailles', 'kg'],
    ['Canard', 'frigo', 'Viandes et volailles', 'kg'],

    // CHARCUTERIE

    ['Jambon', 'frigo', 'Charcuterie', 'g'],
    ['Lardons', 'frigo', 'Charcuterie', 'g'],
    ['Saucisses fraîches', 'frigo', 'Charcuterie', 'kg'],
    ['Saucisses fumées', 'frigo', 'Charcuterie', 'kg'],
    ['Boucané', 'frigo', 'Charcuterie', 'kg'],
    ['Chorizo', 'frigo', 'Charcuterie', 'g'],
    ['Boudin créole', 'frigo', 'Charcuterie', 'kg'],

    // POISSONS ET FRUITS DE MER

    ['Thon frais', 'frigo', 'Poissons et fruits de mer', 'kg'],
    ['Espadon', 'frigo', 'Poissons et fruits de mer', 'kg'],
    ['Dorade', 'frigo', 'Poissons et fruits de mer', 'kg'],
    ['Crevettes', 'frigo', 'Poissons et fruits de mer', 'kg'],
    ['Camarons', 'frigo', 'Poissons et fruits de mer', 'kg'],
    ['Bichiques', 'frigo', 'Poissons et fruits de mer', 'kg'],
    ['Zourite', 'frigo', 'Poissons et fruits de mer', 'kg'],

    // SAUCES ET CONDIMENTS

    ['Mayonnaise', 'frigo', 'Sauces et condiments', 'g'],
    ['Ketchup', 'frigo', 'Sauces et condiments', 'g'],
    ['Moutarde', 'frigo', 'Sauces et condiments', 'g'],
    ['Sauce piment', 'frigo', 'Sauces et condiments', 'bouteille'],

    // PLACARDS - FÉCULENTS

    ['Riz thaï', 'placard', 'Riz, pâtes et féculents', 'kg'],
    ['Riz basmati', 'placard', 'Riz, pâtes et féculents', 'kg'],
    ['Riz blanc', 'placard', 'Riz, pâtes et féculents', 'kg'],
    ['Spaghetti', 'placard', 'Riz, pâtes et féculents', 'g'],
    ['Penne', 'placard', 'Riz, pâtes et féculents', 'g'],
    ['Coquillettes', 'placard', 'Riz, pâtes et féculents', 'g'],
    ['Nouilles chinoises', 'placard', 'Riz, pâtes et féculents', 'g'],
    ['Vermicelles', 'placard', 'Riz, pâtes et féculents', 'g'],
    ['Semoule', 'placard', 'Riz, pâtes et féculents', 'g'],
    ['Pommes de terre', 'placard', 'Riz, pâtes et féculents', 'kg'],
    ['Patates douces', 'placard', 'Riz, pâtes et féculents', 'kg'],
    ['Manioc', 'placard', 'Riz, pâtes et féculents', 'kg'],

    // LÉGUMINEUSES

    ['Lentilles', 'placard', 'Légumineuses', 'kg'],
    ['Haricots rouges', 'placard', 'Légumineuses', 'kg'],
    ['Haricots blancs', 'placard', 'Légumineuses', 'kg'],
    ['Pois du Cap', 'placard', 'Légumineuses', 'kg'],
    ['Pois chiches', 'placard', 'Légumineuses', 'kg'],
    ['Gros pois', 'placard', 'Légumineuses', 'kg'],

    // CONSERVES ET BOCAUX

    ['Thon en conserve', 'placard', 'Conserves et bocaux', 'boîte'],
    ['Sardines', 'placard', 'Conserves et bocaux', 'boîte'],
    ['Maïs', 'placard', 'Conserves et bocaux', 'boîte'],
    ['Petits pois', 'placard', 'Conserves et bocaux', 'boîte'],
    ['Tomates pelées', 'placard', 'Conserves et bocaux', 'boîte'],
    ['Concentré de tomate', 'placard', 'Conserves et bocaux', 'boîte'],
    ['Lait de coco', 'placard', 'Conserves et bocaux', 'boîte'],
    ['Champignons en conserve', 'placard', 'Conserves et bocaux', 'boîte'],
    ['Cornichons', 'placard', 'Conserves et bocaux', 'bocal'],

    // FARINES ET PÂTISSERIE

    ['Farine', 'placard', 'Farines et pâtisserie', 'kg'],
    ['Sucre blanc', 'placard', 'Farines et pâtisserie', 'kg'],
    ['Sucre roux', 'placard', 'Farines et pâtisserie', 'kg'],
    ['Sucre glace', 'placard', 'Farines et pâtisserie', 'g'],
    ['Levure chimique', 'placard', 'Farines et pâtisserie', 'sachet'],
    ['Levure boulangère', 'placard', 'Farines et pâtisserie', 'sachet'],
    ['Maïzena', 'placard', 'Farines et pâtisserie', 'g'],
    ['Chocolat pâtissier', 'placard', 'Farines et pâtisserie', 'g'],
    ['Vanille', 'placard', 'Farines et pâtisserie', 'pièce'],

    // HUILES ET VINAIGRES

    ['Huile de tournesol', 'placard', 'Huiles et vinaigres', 'L'],
    ['Huile d’olive', 'placard', 'Huiles et vinaigres', 'L'],
    ['Huile de colza', 'placard', 'Huiles et vinaigres', 'L'],
    ['Huile de sésame', 'placard', 'Huiles et vinaigres', 'L'],
    ['Vinaigre blanc', 'placard', 'Huiles et vinaigres', 'L'],
    ['Vinaigre balsamique', 'placard', 'Huiles et vinaigres', 'L'],

    // ÉPICES ET CONDIMENTS

    ['Sel', 'placard', 'Épices et condiments', 'g'],
    ['Poivre', 'placard', 'Épices et condiments', 'g'],
    ['Curcuma', 'placard', 'Épices et condiments', 'g'],
    ['Massalé', 'placard', 'Épices et condiments', 'g'],
    ['Cumin', 'placard', 'Épices et condiments', 'g'],
    ['Paprika', 'placard', 'Épices et condiments', 'g'],
    ['Cannelle', 'placard', 'Épices et condiments', 'g'],
    ['Thym', 'placard', 'Épices et condiments', 'g'],
    ['Laurier', 'placard', 'Épices et condiments', 'g'],
    ['Oignons', 'placard', 'Épices et condiments', 'kg'],
    ['Ail', 'placard', 'Épices et condiments', 'g'],
    ['Sauce soja', 'placard', 'Épices et condiments', 'bouteille'],
    ['Sauce huître', 'placard', 'Épices et condiments', 'bouteille'],
    ['Bouillon cube', 'placard', 'Épices et condiments', 'boîte'],

    // PETIT-DÉJEUNER

    ['Café', 'placard', 'Petit-déjeuner', 'g'],
    ['Thé', 'placard', 'Petit-déjeuner', 'boîte'],
    ['Chocolat en poudre', 'placard', 'Petit-déjeuner', 'g'],
    ['Céréales', 'placard', 'Petit-déjeuner', 'g'],
    ['Confiture', 'placard', 'Petit-déjeuner', 'g'],
    ['Miel', 'placard', 'Petit-déjeuner', 'g'],
    ['Pain de mie', 'placard', 'Petit-déjeuner', 'paquet'],
    ['Biscottes', 'placard', 'Petit-déjeuner', 'paquet'],

    // BISCUITS ET GOURMANDISES

    ['Biscuits', 'placard', 'Biscuits et gourmandises', 'paquet'],
    ['Chocolat', 'placard', 'Biscuits et gourmandises', 'g'],
    ['Bonbons', 'placard', 'Biscuits et gourmandises', 'sachet'],
    ['Chips', 'placard', 'Biscuits et gourmandises', 'sachet'],
    ['M&M’s', 'placard', 'Biscuits et gourmandises', 'sachet'],

    // BOISSONS

    ['Eau', 'placard', 'Boissons', 'L'],
    ['Jus de fruits', 'placard', 'Boissons', 'L'],
    ['Soda', 'placard', 'Boissons', 'L'],
    ['Sirop', 'placard', 'Boissons', 'bouteille'],
    ['Lait UHT', 'placard', 'Boissons', 'L'],

    // PRODUITS D’ENTRETIEN

    ['Liquide vaisselle', 'placard', 'Produits d’entretien', 'bouteille'],
    ['Lessive', 'placard', 'Produits d’entretien', 'L'],
    ['Éponges', 'placard', 'Produits d’entretien', 'pièce'],
    ['Sacs poubelle', 'placard', 'Produits d’entretien', 'paquet'],
    ['Papier toilette', 'placard', 'Produits d’entretien', 'paquet'],
    ['Essuie-tout', 'placard', 'Produits d’entretien', 'paquet'],
    ['Papier aluminium', 'placard', 'Produits d’entretien', 'pièce'],
    ['Film alimentaire', 'placard', 'Produits d’entretien', 'pièce'],

    // CONGÉLATEUR

    ['Poulet surgelé', 'congelateur', 'Viandes et volailles', 'kg'],
    ['Steaks hachés', 'congelateur', 'Viandes et volailles', 'pièce'],
    ['Poisson surgelé', 'congelateur', 'Poissons et fruits de mer', 'kg'],
    ['Crevettes surgelées', 'congelateur', 'Poissons et fruits de mer', 'kg'],
    ['Légumes surgelés', 'congelateur', 'Fruits et légumes', 'kg'],
    ['Frites', 'congelateur', 'Autres surgelés', 'kg'],
    ['Samoussas', 'congelateur', 'Plats préparés', 'pièce'],
    ['Bouchons', 'congelateur', 'Plats préparés', 'pièce'],
    ['Nems', 'congelateur', 'Plats préparés', 'pièce'],
    ['Pizza surgelée', 'congelateur', 'Plats préparés', 'pièce'],
    ['Pain surgelé', 'congelateur', 'Pains et viennoiseries', 'pièce'],
    ['Croissants', 'congelateur', 'Pains et viennoiseries', 'pièce'],
    ['Glace', 'congelateur', 'Glaces et desserts', 'L']
];
