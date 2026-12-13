/* Heritage labels for every country in the country picker.
 * Brand names Wikidata and OSM are deliberately invariant.
 * Countries with multiple official languages retain each native variant.
 */
(function (window) {
    'use strict';
    // group, inventories, destroyed/damaged OSM objects
    var labels = {
        en: ['Heritage', 'National and regional inventories', 'OSM destroyed and damaged'],
        ro: ['Patrimoniu', 'Inventare naționale și regionale', 'OSM — obiective distruse și deteriorate'],
        sq: ['Trashëgimia', 'Inventarët kombëtarë dhe rajonalë', 'OSM — objekte të shkatërruara dhe të dëmtuara'],
        ca: ['Patrimoni', 'Inventaris nacionals i regionals', 'OSM — elements destruïts i danyats'],
        hy: ['Ժառանգություն', 'Ազգային և տարածաշրջանային գույքացուցակներ', 'OSM — ավերված և վնասված օբյեկտներ'],
        de: ['Kulturerbe', 'Nationale und regionale Inventare', 'OSM — zerstörte und beschädigte Objekte'],
        az: ['İrs', 'Milli və regional inventarlar', 'OSM — dağıdılmış və zədələnmiş obyektlər'],
        be: ['Спадчына', 'Нацыянальныя і рэгіянальныя рэестры', 'OSM — знішчаныя і пашкоджаныя аб’екты'],
        ru: ['Наследие', 'Национальные и региональные реестры', 'OSM — разрушенные и повреждённые объекты'],
        nl: ['Erfgoed', 'Nationale en regionale inventarissen', 'OSM — verwoeste en beschadigde objecten'],
        fr: ['Patrimoine', 'Inventaires nationaux et régionaux', 'OSM — sites détruits et endommagés'],
        bs: ['Baština', 'Nacionalni i regionalni inventari', 'OSM — uništeni i oštećeni objekti'],
        hr: ['Baština', 'Nacionalni i regionalni inventari', 'OSM — uništeni i oštećeni objekti'],
        sr: ['Наслеђе', 'Национални и регионални инвентари', 'OSM — уништени и оштећени објекти'],
        bg: ['Наследство', 'Национални и регионални регистри', 'OSM — разрушени и повредени обекти'],
        el: ['Κληρονομιά', 'Εθνικοί και περιφερειακοί κατάλογοι', 'OSM — κατεστραμμένα αντικείμενα και αντικείμενα με ζημιές'],
        tr: ['Miras', 'Ulusal ve bölgesel envanterler', 'OSM — yıkılmış ve hasar görmüş yapılar'],
        cs: ['Dědictví', 'Národní a regionální soupisy', 'OSM — zničené a poškozené objekty'],
        da: ['Kulturarv', 'Nationale og regionale registre', 'OSM — ødelagte og beskadigede objekter'],
        et: ['Pärand', 'Riiklikud ja piirkondlikud inventuurid', 'OSM — hävinud ja kahjustatud objektid'],
        fi: ['Kulttuuriperintö', 'Kansalliset ja alueelliset inventoinnit', 'OSM — tuhoutuneet ja vaurioituneet kohteet'],
        sv: ['Kulturarv', 'Nationella och regionala inventeringar', 'OSM — förstörda och skadade objekt'],
        ka: ['მემკვიდრეობა', 'ეროვნული და რეგიონული ნუსხები', 'OSM — განადგურებული და დაზიანებული ობიექტები'],
        hu: ['Örökség', 'Országos és regionális nyilvántartások', 'OSM — elpusztult és sérült objektumok'],
        is: ['Menningararfur', 'Þjóðbundnar og svæðisbundnar skrár', 'OSM — eyðilagðir og skemmdir staðir'],
        ga: ['Oidhreacht', 'Fardail náisiúnta agus réigiúnacha', 'OSM — suíomhanna scriosta agus damáistithe'],
        it: ['Patrimonio', 'Inventari nazionali e regionali', 'OSM — siti distrutti e danneggiati'],
        lv: ['Mantojums', 'Valsts un reģionālie inventarizācijas saraksti', 'OSM — iznīcināti un bojāti objekti'],
        lt: ['Paveldas', 'Nacionaliniai ir regioniniai inventoriai', 'OSM — sunaikinti ir apgadinti objektai'],
        lb: ['Ierwen', 'National a regional Inventairen', 'OSM — zerstéiert a beschiedegt Objeten'],
        mt: ['Wirt', 'Inventarji nazzjonali u reġjonali', 'OSM — siti meqruda u bil-ħsara'],
        'sr-Latn': ['Nasljeđe', 'Nacionalni i regionalni inventari', 'OSM — uništeni i oštećeni objekti'],
        mk: ['Наследство', 'Национални и регионални регистри', 'OSM — уништени и оштетени објекти'],
        no: ['Kulturarv', 'Nasjonale og regionale registre', 'OSM — ødelagte og skadede objekter'],
        pl: ['Dziedzictwo', 'Krajowe i regionalne inwentarze', 'OSM — obiekty zniszczone i uszkodzone'],
        pt: ['Património', 'Inventários nacionais e regionais', 'OSM — locais destruídos e danificados'],
        sk: ['Dedičstvo', 'Národné a regionálne súpisy', 'OSM — zničené a poškodené objekty'],
        sl: ['Dediščina', 'Državni in regionalni inventarji', 'OSM — uničeni in poškodovani objekti'],
        es: ['Patrimonio', 'Inventarios nacionales y regionales', 'OSM — sitios destruidos y dañados'],
        rm: ['Patrimoni', 'Inventaris naziunals e regiunals', 'OSM — objects destruids e donnegiads'],
        uk: ['Спадщина', 'Національні та регіональні реєстри', 'OSM — знищені та пошкоджені об’єкти'],
        la: ['Patrimonium', 'Inventaria nationalia et regionalia', 'OSM — loca deleta et laesa']
    };
    var countries = {
        AL:['sq'], AD:['ca'], AM:['hy'], AT:['de'], AZ:['az'], BY:['be','ru'],
        BE:['nl','fr','de'], BA:['bs','hr','sr'], BG:['bg'], HR:['hr'], CY:['el','tr'],
        CZ:['cs'], DK:['da'], EE:['et'], FI:['fi','sv'], FR:['fr'], GE:['ka'], DE:['de'],
        GR:['el'], HU:['hu'], IS:['is'], IE:['ga','en'], IT:['it'], XK:['sq','sr'],
        LV:['lv'], LI:['de'], LT:['lt'], LU:['lb','fr','de'], MT:['mt','en'], MD:['ro'],
        MC:['fr'], ME:['sr-Latn'], NL:['nl'], MK:['mk'], NO:['no'], PL:['pl'], PT:['pt'],
        RO:['ro'], RU:['ru'], SM:['it'], RS:['sr'], SK:['sk'], SI:['sl'], ES:['es'],
        SE:['sv'], CH:['de','fr','it','rm'], TR:['tr'], UA:['uk'], GB:['en'], VA:['it','la']
    };
    function label(locale, id) {
        if (id === 'osm') return 'OSM';
        if (id === 'wikidata') return 'Wikidata';
        return (labels[locale] || labels.en)[{group:0,inventories:1,damage:2}[id]] || id;
    }
    function text(iso, id, englishFirst) {
        var english = label('en', id);
        var variants = (countries[iso] || ['en']).map(function (locale) { return label(locale, id); });
        variants = variants.filter(function (value, index) { return variants.indexOf(value) === index; });
        var native = variants.join(' / ');
        var translated = variants.filter(function (value) { return value !== english; }).join(' / ');
        return { primary: englishFirst ? english : native, secondary: englishFirst ? translated : (variants.indexOf(english) !== -1 ? '' : english) };
    }
    window.DetectLabHeritageI18n = { text: text, countries: countries };
}(window));
