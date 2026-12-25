import { Constituency } from '../types/election';

export interface StateSeatGroup {
  state: string;
  stateHi: string;
  epicPrefix: string;
  isUT?: boolean;
  /** Tuple: [pcNumber, englishName, hindiNameOrBlank, defaultPhase] */
  seats: Array<[number, string, string?, number?]>;
}

/**
 * Complete directory of all 543 Lok Sabha Parliamentary Constituencies of India
 * across all 28 States and 8 Union Territories.
 */
export const INDIA_STATE_SEAT_GROUPS: StateSeatGroup[] = [
  {
    state: 'Andhra Pradesh',
    stateHi: 'आंध्र प्रदेश',
    epicPrefix: 'APR',
    seats: [
      [1, 'Araku (ST)'], [2, 'Srikakulam'], [3, 'Vizianagaram'], [4, 'Visakhapatnam'],
      [5, 'Anakapalli'], [6, 'Kakinada'], [7, 'Amalapuram (SC)'], [8, 'Rajahmundry'],
      [9, 'Narasapuram'], [10, 'Eluru'], [11, 'Machilipatnam'], [12, 'Vijayawada'],
      [13, 'Guntur'], [14, 'Narasaraopet'], [15, 'Bapatla (SC)'], [16, 'Ongole'],
      [17, 'Nandyal'], [18, 'Kurnool'], [19, 'Anantapur'], [20, 'Hindupur'],
      [21, 'Kadapa'], [22, 'Nellore'], [23, 'Tirupati (SC)'], [24, 'Rajampet'],
      [25, 'Chittoor (SC)'],
    ],
  },
  {
    state: 'Arunachal Pradesh',
    stateHi: 'अरुणाचल प्रदेश',
    epicPrefix: 'ARP',
    seats: [
      [1, 'Arunachal West'],
      [2, 'Arunachal East'],
    ],
  },
  {
    state: 'Assam',
    stateHi: 'असम',
    epicPrefix: 'ASM',
    seats: [
      [1, 'Kokrajhar (ST)'], [2, 'Dhubri'], [3, 'Barpeta'], [4, 'Darrang-Udalguri'],
      [5, 'Guwahati'], [6, 'Diphu (ST)'], [7, 'Karimganj'], [8, 'Silchar (SC)'],
      [9, 'Nagaon'], [10, 'Kaziranga'], [11, 'Sonitpur'], [12, 'Lakhimpur'],
      [13, 'Dibrugarh'], [14, 'Jorhat'],
    ],
  },
  {
    state: 'Bihar',
    stateHi: 'बिहार',
    epicPrefix: 'BHR',
    seats: [
      [1, 'Valmiki Nagar'], [2, 'Paschim Champaran'], [3, 'Purvi Champaran'], [4, 'Sheohar'],
      [5, 'Sitamarhi'], [6, 'Madhubani'], [7, 'Jhanjharpur'], [8, 'Supaul'],
      [9, 'Araria'], [10, 'Kishanganj'], [11, 'Katihar'], [12, 'Purnia'],
      [13, 'Madhepura'], [14, 'Darbhanga'], [15, 'Muzaffarpur'], [16, 'Vaishali'],
      [17, 'Gopalganj (SC)'], [18, 'Siwan'], [19, 'Maharajganj'], [20, 'Saran'],
      [21, 'Hajipur (SC)'], [22, 'Ujiarpur'], [23, 'Samastipur (SC)'], [24, 'Begusarai'],
      [25, 'Khagaria'], [26, 'Bhagalpur'], [27, 'Banka'], [28, 'Munger'],
      [29, 'Nalanda'], [30, 'Patna Sahib'], [31, 'Pataliputra'], [32, 'Arrah'],
      [33, 'Buxar'], [34, 'Sasaram (SC)'], [35, 'Karakat'], [36, 'Jahanabad'],
      [37, 'Aurangabad'], [38, 'Gaya (SC)'], [39, 'Nawada'], [40, 'Jamui (SC)'],
    ],
  },
  {
    state: 'Chhattisgarh',
    stateHi: 'छत्तीसगढ़',
    epicPrefix: 'CHG',
    seats: [
      [1, 'Sarguja (ST)'], [2, 'Raigarh (ST)'], [3, 'Janjgir-Champa (SC)'], [4, 'Korba'],
      [5, 'Bilaspur'], [6, 'Rajnandgaon'], [7, 'Durg'], [8, 'Raipur'],
      [9, 'Mahasamund'], [10, 'Bastar (ST)'], [11, 'Kanker (ST)'],
    ],
  },
  {
    state: 'Goa',
    stateHi: 'गोवा',
    epicPrefix: 'GOA',
    seats: [
      [1, 'North Goa'],
      [2, 'South Goa'],
    ],
  },
  {
    state: 'Gujarat',
    stateHi: 'गुजरात',
    epicPrefix: 'GUJ',
    seats: [
      [1, 'Kachchh (SC)'], [2, 'Banaskantha'], [3, 'Patan'], [4, 'Mahesana'],
      [5, 'Sabarkantha'], [6, 'Gandhinagar', 'गांधीनगर', 3], [7, 'Ahmedabad East'], [8, 'Ahmedabad West (SC)'],
      [9, 'Surendranagar'], [10, 'Rajkot'], [11, 'Porbandar'], [12, 'Jamnagar'],
      [13, 'Junagadh'], [14, 'Amreli'], [15, 'Bhavnagar'], [16, 'Anand'],
      [17, 'Kheda'], [18, 'Panchmahal'], [19, 'Dahod (ST)'], [20, 'Vadodara'],
      [21, 'Chhota Udaipur (ST)'], [22, 'Bharuch'], [23, 'Bardoli (ST)'], [24, 'Surat'],
      [25, 'Navsari'], [26, 'Valsad (ST)'],
    ],
  },
  {
    state: 'Haryana',
    stateHi: 'हरियाणा',
    epicPrefix: 'HRY',
    seats: [
      [1, 'Ambala (SC)'], [2, 'Kurukshetra'], [3, 'Sirsa (SC)'], [4, 'Hisar'],
      [5, 'Karnal'], [6, 'Sonipat'], [7, 'Rohtak'], [8, 'Bhiwani-Mahendragarh'],
      [9, 'Gurgaon'], [10, 'Faridabad'],
    ],
  },
  {
    state: 'Himachal Pradesh',
    stateHi: 'हिमाचल प्रदेश',
    epicPrefix: 'HMP',
    seats: [
      [1, 'Kangra'], [2, 'Mandi'], [3, 'Hamirpur'], [4, 'Shimla (SC)'],
    ],
  },
  {
    state: 'Jharkhand',
    stateHi: 'झारखंड',
    epicPrefix: 'JHR',
    seats: [
      [1, 'Rajmahal (ST)'], [2, 'Dumka (ST)'], [3, 'Godda'], [4, 'Chatra'],
      [5, 'Kodarma'], [6, 'Giridih'], [7, 'Dhanbad'], [8, 'Ranchi'],
      [9, 'Jamshedpur'], [10, 'Singhbhum (ST)'], [11, 'Khunti (ST)'], [12, 'Lohardaga (ST)'],
      [13, 'Palamau (SC)'], [14, 'Hazaribagh'],
    ],
  },
  {
    state: 'Karnataka',
    stateHi: 'कर्नाटक',
    epicPrefix: 'KAR',
    seats: [
      [1, 'Chikkodi'], [2, 'Belgaum'], [3, 'Bagalkot'], [4, 'Bijapur (SC)'],
      [5, 'Gulbarga (SC)'], [6, 'Raichur (ST)'], [7, 'Bidar'], [8, 'Koppal'],
      [9, 'Bellary (ST)'], [10, 'Haveri'], [11, 'Dharwad'], [12, 'Uttara Kannada'],
      [13, 'Davanagere'], [14, 'Shimoga'], [15, 'Udupi Chikmagalur'], [16, 'Hassan'],
      [17, 'Dakshina Kannada'], [18, 'Chitradurga (SC)'], [19, 'Tumkur'], [20, 'Mandya'],
      [21, 'Mysore'], [22, 'Chamarajanagar (SC)'], [23, 'Bangalore Rural'], [24, 'Bangalore North'],
      [25, 'Bangalore Central'], [26, 'Bangalore South', 'बैंगलोर दक्षिण', 2], [27, 'Chikkballapur'], [28, 'Kolar (SC)'],
    ],
  },
  {
    state: 'Kerala',
    stateHi: 'केरल',
    epicPrefix: 'KER',
    seats: [
      [1, 'Kasaragod'], [2, 'Kannur'], [3, 'Vatakara'], [4, 'Wayanad', 'वायनाड', 2],
      [5, 'Kozhikode'], [6, 'Malappuram'], [7, 'Ponnani'], [8, 'Palakkad'],
      [9, 'Alathur (SC)'], [10, 'Thrissur'], [11, 'Chalakudy'], [12, 'Ernakulam'],
      [13, 'Idukki'], [14, 'Kottayam'], [15, 'Alappuzha'], [16, 'Mavelikkara (SC)'],
      [17, 'Pathanamthitta'], [18, 'Kollam'], [19, 'Attingal'], [20, 'Thiruvananthapuram'],
    ],
  },
  {
    state: 'Madhya Pradesh',
    stateHi: 'मध्य प्रदेश',
    epicPrefix: 'MPR',
    seats: [
      [1, 'Morena'], [2, 'Bhind (SC)'], [3, 'Gwalior'], [4, 'Guna'],
      [5, 'Sagar'], [6, 'Tikamgarh (SC)'], [7, 'Damoh'], [8, 'Khajuraho'],
      [9, 'Satna'], [10, 'Rewa'], [11, 'Sidhi'], [12, 'Shahdol (ST)'],
      [13, 'Jabalpur'], [14, 'Mandla (ST)'], [15, 'Balaghat'], [16, 'Chhindwara'],
      [17, 'Hoshangabad'], [18, 'Vidisha'], [19, 'Bhopal'], [20, 'Rajgarh'],
      [21, 'Dewas (SC)'], [22, 'Ujjain (SC)'], [23, 'Mandsour'], [24, 'Ratlam (ST)'],
      [25, 'Dhar (ST)'], [26, 'Indore'], [27, 'Khargone (ST)'], [28, 'Khandwa'],
      [29, 'Betul (ST)'],
    ],
  },
  {
    state: 'Maharashtra',
    stateHi: 'महाराष्ट्र',
    epicPrefix: 'MHR',
    seats: [
      [1, 'Nandurbar (ST)'], [2, 'Dhule'], [3, 'Jalgaon'], [4, 'Raver'],
      [5, 'Buldhana'], [6, 'Akola'], [7, 'Amravati (SC)'], [8, 'Wardha'],
      [9, 'Ramtek (SC)'], [10, 'Nagpur'], [11, 'Bhandara-Gondiya'], [12, 'Gadchiroli-Chimur (ST)'],
      [13, 'Chandrapur'], [14, 'Yavatmal-Washim'], [15, 'Hingoli'], [16, 'Nanded'],
      [17, 'Parbhani'], [18, 'Jalna'], [19, 'Aurangabad'], [20, 'Dindori (ST)'],
      [21, 'Nashik'], [22, 'Palghar (ST)'], [23, 'Bhiwandi'], [24, 'Kalyan'],
      [25, 'Thane'], [26, 'Mumbai North'], [27, 'Mumbai North West'], [28, 'Mumbai North East'],
      [29, 'Mumbai North Central'], [30, 'Mumbai South Central'], [31, 'Mumbai South'], [32, 'Raigad'],
      [33, 'Maval'], [34, 'Pune'], [35, 'Baramati'], [36, 'Shirur'],
      [37, 'Ahmednagar'], [38, 'Shirdi (SC)'], [39, 'Beed'], [40, 'Osmanabad'],
      [41, 'Latur (SC)'], [42, 'Solapur (SC)'], [43, 'Madha'], [44, 'Sangli'],
      [45, 'Satara'], [46, 'Ratnagiri-Sindhudurg'], [47, 'Kolhapur'], [48, 'Hatkanangle'],
    ],
  },
  {
    state: 'Manipur',
    stateHi: 'मणिपुर',
    epicPrefix: 'MNP',
    seats: [
      [1, 'Inner Manipur'],
      [2, 'Outer Manipur (ST)'],
    ],
  },
  {
    state: 'Meghalaya',
    stateHi: 'मेघालय',
    epicPrefix: 'MGL',
    seats: [
      [1, 'Shillong (ST)'],
      [2, 'Tura (ST)'],
    ],
  },
  {
    state: 'Mizoram',
    stateHi: 'मिजोरम',
    epicPrefix: 'MZR',
    seats: [[1, 'Mizoram (ST)']],
  },
  {
    state: 'Nagaland',
    stateHi: 'नागालैंड',
    epicPrefix: 'NGL',
    seats: [[1, 'Nagaland']],
  },
  {
    state: 'Odisha',
    stateHi: 'ओडिशा',
    epicPrefix: 'ODS',
    seats: [
      [1, 'Bargarh'], [2, 'Sundargarh (ST)'], [3, 'Sambalpur'], [4, 'Keonjhar (ST)'],
      [5, 'Mayurbhanj (ST)'], [6, 'Balasore'], [7, 'Bhadrak (SC)'], [8, 'Jajpur (SC)'],
      [9, 'Dhenkanal'], [10, 'Bolangir'], [11, 'Kalahandi'], [12, 'Nabarangpur (ST)'],
      [13, 'Kandhamal'], [14, 'Cuttack'], [15, 'Kendrapara'], [16, 'Jagatsinghpur (SC)'],
      [17, 'Puri'], [18, 'Bhubaneswar'], [19, 'Aska'], [20, 'Berhampur'],
      [21, 'Koraput (ST)'],
    ],
  },
  {
    state: 'Punjab',
    stateHi: 'पंजाब',
    epicPrefix: 'PNB',
    seats: [
      [1, 'Gurdaspur'], [2, 'Amritsar'], [3, 'Khadoor Sahib'], [4, 'Jalandhar (SC)'],
      [5, 'Hoshiarpur (SC)'], [6, 'Anandpur Sahib'], [7, 'Ludhiana'], [8, 'Fatehgarh Sahib (SC)'],
      [9, 'Faridkot (SC)'], [10, 'Firozpur'], [11, 'Bathinda'], [12, 'Sangrur'],
      [13, 'Patiala'],
    ],
  },
  {
    state: 'Rajasthan',
    stateHi: 'राजस्थान',
    epicPrefix: 'RJS',
    seats: [
      [1, 'Ganganagar (SC)'], [2, 'Bikaner (SC)'], [3, 'Churu'], [4, 'Jhunjhunu'],
      [5, 'Sikar'], [6, 'Jaipur Rural'], [7, 'Jaipur'], [8, 'Alwar'],
      [9, 'Bharatpur (SC)'], [10, 'Karauli-Dholpur (SC)'], [11, 'Dausa (ST)'], [12, 'Tonk-Sawai Madhopur'],
      [13, 'Ajmer'], [14, 'Nagaur'], [15, 'Pali'], [16, 'Jodhpur'],
      [17, 'Barmer'], [18, 'Jalore'], [19, 'Udaipur (ST)'], [20, 'Banswara (ST)'],
      [21, 'Chittorgarh'], [22, 'Rajsamand'], [23, 'Bhilwara'], [24, 'Kota'],
      [25, 'Jhalawar-Baran'],
    ],
  },
  {
    state: 'Sikkim',
    stateHi: 'सिक्किम',
    epicPrefix: 'SKM',
    seats: [[1, 'Sikkim']],
  },
  {
    state: 'Tamil Nadu',
    stateHi: 'तमिलनाडु',
    epicPrefix: 'TNM',
    seats: [
      [1, 'Thiruvallur (SC)'], [2, 'Chennai North'], [3, 'Chennai South'], [4, 'Chennai Central'],
      [5, 'Sriperumbudur'], [6, 'Kancheepuram (SC)'], [7, 'Arakkonam'], [8, 'Vellore'],
      [9, 'Krishnagiri'], [10, 'Dharmapuri'], [11, 'Tiruvannamalai'], [12, 'Arani'],
      [13, 'Viluppuram (SC)'], [14, 'Kallakurichi'], [15, 'Salem'], [16, 'Namakkal'],
      [17, 'Erode'], [18, 'Tiruppur'], [19, 'Nilgiris (SC)'], [20, 'Coimbatore'],
      [21, 'Pollachi'], [22, 'Dindigul'], [23, 'Karur'], [24, 'Tiruchirappalli'],
      [25, 'Perambalur'], [26, 'Cuddalore'], [27, 'Chidambaram (SC)'], [28, 'Mayiladuthurai'],
      [29, 'Nagapattinam (SC)'], [30, 'Thanjavur'], [31, 'Sivaganga'], [32, 'Madurai'],
      [33, 'Theni'], [34, 'Virudhunagar'], [35, 'Ramanathapuram'], [36, 'Thoothukudi'],
      [37, 'Tenkasi (SC)'], [38, 'Tirunelveli'], [39, 'Kanniyakumari'],
    ],
  },
  {
    state: 'Telangana',
    stateHi: 'तेलंगाना',
    epicPrefix: 'TLG',
    seats: [
      [1, 'Adilabad (ST)'], [2, 'Peddapalli (SC)'], [3, 'Karimnagar'], [4, 'Nizamabad'],
      [5, 'Zahirabad'], [6, 'Medak'], [7, 'Malkajgiri'], [8, 'Secunderabad'],
      [9, 'Hyderabad'], [10, 'Chevella'], [11, 'Mahbubnagar'], [12, 'Nagarkurnool (SC)'],
      [13, 'Nalgonda'], [14, 'Bhongir'], [15, 'Warangal (SC)'], [16, 'Mahabubabad (ST)'],
      [17, 'Khammam'],
    ],
  },
  {
    state: 'Tripura',
    stateHi: 'त्रिपुरा',
    epicPrefix: 'TRP',
    seats: [
      [1, 'Tripura West'],
      [2, 'Tripura East (ST)'],
    ],
  },
  {
    state: 'Uttar Pradesh',
    stateHi: 'उत्तर प्रदेश',
    epicPrefix: 'UPR',
    seats: [
      [1, 'Saharanpur'], [2, 'Kairana'], [3, 'Muzaffarnagar'], [4, 'Bijnor'],
      [5, 'Nagina (SC)'], [6, 'Moradabad'], [7, 'Rampur'], [8, 'Sambhal'],
      [9, 'Amroha'], [10, 'Meerut'], [11, 'Baghpat'], [12, 'Ghaziabad'],
      [13, 'Gautam Buddha Nagar', 'गौतम बुद्ध नगर', 2], [14, 'Bulandshahr (SC)'], [15, 'Aligarh'], [16, 'Hathras (SC)'],
      [17, 'Mathura'], [18, 'Agra (SC)'], [19, 'Fatehpur Sikri'], [20, 'Firozabad'],
      [21, 'Mainpuri'], [22, 'Etah'], [23, 'Badaun'], [24, 'Aonla'],
      [25, 'Bareilly'], [26, 'Pilibhit'], [27, 'Shahjahanpur (SC)'], [28, 'Kheri'],
      [29, 'Dhaurahra'], [30, 'Sitapur'], [31, 'Hardoi (SC)'], [32, 'Misrikh (SC)'],
      [33, 'Unnao'], [34, 'Mohanlalganj (SC)'], [35, 'Lucknow'], [36, 'Rae Bareli'],
      [37, 'Amethi'], [38, 'Sultanpur'], [39, 'Pratapgarh'], [40, 'Farrukhabad'],
      [41, 'Etawah (SC)'], [42, 'Kannauj'], [43, 'Kanpur'], [44, 'Akbarpur'],
      [45, 'Jalaun (SC)'], [46, 'Jhansi'], [47, 'Hamirpur'], [48, 'Banda'],
      [49, 'Fatehpur'], [50, 'Kaushambi (SC)'], [51, 'Phulpur'], [52, 'Allahabad (Prayagraj)'],
      [53, 'Barabanki (SC)'], [54, 'Faizabad (Ayodhya)'], [55, 'Ambedkar Nagar'], [56, 'Bahraich (SC)'],
      [57, 'Kaiserganj'], [58, 'Shrawasti'], [59, 'Gonda'], [60, 'Domariyaganj'],
      [61, 'Basti'], [62, 'Sant Kabir Nagar'], [63, 'Maharajganj'], [64, 'Gorakhpur'],
      [65, 'Kushi Nagar'], [66, 'Deoria'], [67, 'Bansgaon (SC)'], [68, 'Lalganj (SC)'],
      [69, 'Azamgarh'], [70, 'Ghosi'], [71, 'Salempur'], [72, 'Ballia'],
      [73, 'Jaunpur'], [74, 'Machhlishahr (SC)'], [75, 'Ghazipur'], [76, 'Chandauli'],
      [77, 'Varanasi', 'वाराणसी', 7], [78, 'Bhadohi'], [79, 'Mirzapur'], [80, 'Robertsganj (SC)'],
    ],
  },
  {
    state: 'Uttarakhand',
    stateHi: 'उत्तराखंड',
    epicPrefix: 'UKD',
    seats: [
      [1, 'Tehri Garhwal'], [2, 'Garhwal'], [3, 'Almora (SC)'],
      [4, 'Nainital-Udhamsingh Nagar'], [5, 'Haridwar'],
    ],
  },
  {
    state: 'West Bengal',
    stateHi: 'पश्चिम बंगाल',
    epicPrefix: 'WBG',
    seats: [
      [1, 'Coochbehar (SC)'], [2, 'Alipurduars (ST)'], [3, 'Jalpaiguri (SC)'], [4, 'Darjeeling'],
      [5, 'Raiganj'], [6, 'Balurghat'], [7, 'Maldaha Uttar'], [8, 'Maldaha Dakshin'],
      [9, 'Jangipur'], [10, 'Baharampur'], [11, 'Murshidabad'], [12, 'Krishnanagar'],
      [13, 'Ranaghat (SC)'], [14, 'Bangaon (SC)'], [15, 'Barrackpore'], [16, 'Dum Dum'],
      [17, 'Barasat'], [18, 'Basirhat'], [19, 'Jaynagar (SC)'], [20, 'Mathurapur (SC)'],
      [21, 'Diamond Harbour'], [22, 'Jadavpur'], [23, 'Kolkata Dakshin'], [24, 'Kolkata Uttar'],
      [25, 'Howrah'], [26, 'Uluberia'], [27, 'Srerampur'], [28, 'Hooghly'],
      [29, 'Arambagh (SC)'], [30, 'Tamluk'], [31, 'Kanthi'], [32, 'Ghatal'],
      [33, 'Jhargram (ST)'], [34, 'Medinipur'], [35, 'Purulia'], [36, 'Bankura'],
      [37, 'Bishnupur (SC)'], [38, 'Bardhaman Purba (SC)'], [39, 'Bardhaman-Durgapur'], [40, 'Asansol'],
      [41, 'Bolpur (SC)'], [42, 'Birbhum'],
    ],
  },
  // ---- 8 UNION TERRITORIES ----
  {
    state: 'Andaman and Nicobar Islands',
    stateHi: 'अंडमान और निकोबार द्वीप समूह',
    epicPrefix: 'ANI',
    isUT: true,
    seats: [[1, 'Andaman and Nicobar Islands']],
  },
  {
    state: 'Chandigarh',
    stateHi: 'चंडीगढ़',
    epicPrefix: 'CHD',
    isUT: true,
    seats: [[1, 'Chandigarh']],
  },
  {
    state: 'Dadra and Nagar Haveli and Daman and Diu',
    stateHi: 'दादरा और नगर हवेली और दमन और दीव',
    epicPrefix: 'DNH',
    isUT: true,
    seats: [
      [1, 'Dadra and Nagar Haveli (ST)'],
      [2, 'Daman and Diu'],
    ],
  },
  {
    state: 'Jammu and Kashmir',
    stateHi: 'जम्मू और कश्मीर',
    epicPrefix: 'JKS',
    isUT: true,
    seats: [
      [1, 'Baramulla'], [2, 'Srinagar'], [3, 'Anantnag-Rajouri'], [4, 'Udhampur'], [5, 'Jammu'],
    ],
  },
  {
    state: 'Ladakh',
    stateHi: 'लद्दाख',
    epicPrefix: 'LDK',
    isUT: true,
    seats: [[1, 'Ladakh']],
  },
  {
    state: 'Lakshadweep',
    stateHi: 'लक्षद्वीप',
    epicPrefix: 'LKD',
    isUT: true,
    seats: [[1, 'Lakshadweep (ST)']],
  },
  {
    state: 'NCT of Delhi',
    stateHi: 'राष्ट्रीय राजधानी क्षेत्र दिल्ली',
    epicPrefix: 'DLH',
    isUT: true,
    seats: [
      [1, 'Chandni Chowk'], [2, 'North East Delhi'], [3, 'East Delhi'],
      [4, 'New Delhi', 'नई दिल्ली', 6], [5, 'North West Delhi (SC)'], [6, 'West Delhi'],
      [7, 'South Delhi'],
    ],
  },
  {
    state: 'Puducherry',
    stateHi: 'पुदुचेरी',
    epicPrefix: 'PDC',
    isUT: true,
    seats: [[1, 'Puducherry']],
  },
];

// Keep stable IDs for the 6 featured constituencies that have detailed real candidate profiles
const FEATURED_ID_MAP: Record<string, string> = {
  'Uttar Pradesh::13': 'pc_gautam_buddha_nagar',
  'Uttar Pradesh::77': 'pc_varanasi',
  'NCT of Delhi::4': 'pc_new_delhi',
  'Kerala::4': 'pc_wayanad',
  'Gujarat::6': 'pc_gandhinagar',
  'Karnataka::26': 'pc_bangalore_south',
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export const STATE_EPIC_PREFIX_MAP: Record<string, string> = INDIA_STATE_SEAT_GROUPS.reduce(
  (acc, group) => {
    acc[group.state] = group.epicPrefix;
    return acc;
  },
  {} as Record<string, string>
);

export const ALL_INDIA_STATES: Array<{
  state: string;
  stateHi: string;
  seatCount: number;
  isUT: boolean;
}> = INDIA_STATE_SEAT_GROUPS.map((g) => ({
  state: g.state,
  stateHi: g.stateHi,
  seatCount: g.seats.length,
  isUT: Boolean(g.isUT),
}));

export function buildAllIndiaConstituencies(featuredOverrides: Constituency[]): Constituency[] {
  const overrideById = new Map(featuredOverrides.map((c) => [c.id, c]));
  const list: Constituency[] = [];

  for (const group of INDIA_STATE_SEAT_GROUPS) {
    for (const [pcNum, rawName, nameHi, phase] of group.seats) {
      const overrideKey = `${group.state}::${pcNum}`;
      const id =
        FEATURED_ID_MAP[overrideKey] ||
        `pc_${slugify(group.epicPrefix)}_${String(pcNum).padStart(2, '0')}_${slugify(rawName)}`;

      const existing = overrideById.get(id);
      if (existing) {
        list.push(existing);
        continue;
      }

      // Deterministic demo elector counts (realistic Lok Sabha scale)
      const seed = (group.state.charCodeAt(0) * 31 + pcNum * 17) % 100;
      const totalElectors = 1250000 + seed * 11500;
      const turnoutPct = 0.56 + (seed % 22) * 0.01;
      const totalVotesPolled = Math.round(totalElectors * turnoutPct);
      const calcPhase = phase || ((pcNum - 1) % 7) + 1;

      list.push({
        id,
        code: `PC-${String(pcNum).padStart(2, '0')}`,
        name: rawName,
        nameHi: nameHi || rawName,
        state: group.state,
        stateHi: group.stateHi,
        type: 'Lok Sabha',
        totalElectors,
        totalVotesPolled,
        phase: calcPhase,
      });
    }
  }

  return list;
}
