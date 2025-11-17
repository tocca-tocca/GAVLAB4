/* ----------------------------------------------------------
WebGL App, Vytautas Magnus University, faculty of Informatics
---------------------------------------------------------- */

// Import modules
import * as THREE from 'three';
import Stats from 'addons/libs/stats.module.js';
import { OrbitControls } from 'addons/controls/OrbitControls.js';
import { GUI } from 'addons/libs/lil-gui.module.min.js';
import TWEEN from 'addons/libs/tween.module.js';
import { createMultiMaterialObject } from 'addons/utils/SceneUtils.js';
import { GLTFLoader } from 'addons/loaders/GLTFLoader.js';

// Global variables
const mainContainer = document.getElementById('webgl-scene');
const fpsContainer = document.getElementById('fps');
let stats = null;
let scene, camera, renderer = null;
let camControls = null;

// needed for menu
let ctrl = null;
let gui = new GUI();

// needed for model animations
let foxsilly = new THREE.Group();
const mixers = []; // общий массив для апдейта
const mixerRefs = { FoxSilly: null, Noot: null }; // прямые ссылки на миксеры
const timer = new THREE.Timer();

let foxSillyPaused = false;
let nootPaused = false;

// Объект для хранения hitboxes и их моделей
const clickableObjects = {
    FoxSilly: { hitbox: null, paused: false },
    Noot: { hitbox: null, paused: false }
};

// Night mode variables
let isNightMode = false;
let spotLight = null;
let ambientLight = null;
let christmasLight = null; // light near the tree for night mode
let streetLight = null; // bright street lamp light for night mode

// sound variables
let listener = null;
let sound = null;
let audioLoader = null;
let controlBoxParams = {
    soundon: false,
    nightMode: false
};

// array for ornaments
const ornaments = [];

// Cube reference and GUI params
let bumpCube = null;
const cubeParams = {
    width: 2,
    height: 2,
    depth: 3
};

// Textured panel (was circle) reference and GUI params
let texturedPanel = null;
const panelParams = {
    width: 2,
    height: 2,
    depth: 8
};



// needed for raycasting
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let intersects;

// Scene
function createScene(){
    scene = new THREE.Scene();
    scene.background = new THREE.Color( 0xffffff );
}

// FPS counter
function createStats(){
    stats = new Stats();
    stats.showPanel( 0 ); // 0: fps, 1: ms, 2: mb, 3+: custom
    fpsContainer.appendChild( stats.dom );
}

// Camera object
function createPerspectiveCamera(){
    const fov = 45;
    const aspect = mainContainer.clientWidth / mainContainer.clientHeight;
    const near = 0.1;
    const far = 500; // meters
    camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
    camera.position.x = 0;
    camera.position.y = 8;
    camera.position.z = 20;
    camera.lookAt(scene.position);
}// Interactive controls
function createControls(){
    camControls = new OrbitControls(camera, mainContainer);
    camControls.autoRotate = false;

    camControls.target.set( 0, 2, 0 );
    camControls.maxPolarAngle = THREE.MathUtils.degToRad( 90 );
    camControls.maxDistance = 35;
    camControls.minDistance = 8;
    camControls.enablePan = false;
    camControls.update();
}// Light objects
function createLights(){
    spotLight = new THREE.SpotLight( 0xffffff );
    spotLight.position.set( -20, 25, 10 );
    spotLight.shadow.mapSize.width = 2048; 
    spotLight.shadow.mapSize.height = 2048;
    spotLight.intensity = 5;
    spotLight.distance = 200;
    spotLight.angle = Math.PI/3;
    spotLight.penumbra = 0.4; // 0 - 1
    spotLight.decay = 0.2;
    spotLight.castShadow = true;
    
    // 💡 ВАЖНОЕ ИСПРАВЛЕНИЕ: Добавление отрицательного смещения (Bias)
    // Начните с небольшого отрицательного значения и постепенно уменьшайте, если полосы остаются.
    // Отрицательное значение смещает тень "внутрь" объекта, чтобы избежать Shadow Acne.
    spotLight.shadow.bias = -0.0003; // Попробуйте -0.001, -0.005, -0.01
    // small normalBias and radius help reduce shadow acne/striping for detailed meshes
    spotLight.shadow.normalBias = 0.03;
    spotLight.shadow.radius = 2;
    
    scene.add( spotLight );

    ambientLight = new THREE.AmbientLight( 0xffffff, 0.2 );
    scene.add( ambientLight );
    
    // Create warm light near the tree for night mode (slightly brighter)
    christmasLight = new THREE.PointLight( 0xffaa00, 60, 60 );
    christmasLight.position.set( 6.05, 7.35, 0.55 );
    christmasLight.castShadow = true;
    christmasLight.shadow.mapSize.width = 1024;
    christmasLight.shadow.mapSize.height = 1024;
    // tweak bias/normalBias to reduce shadow artifacts on small ornaments and models
    christmasLight.shadow.bias = -0.0004;
    christmasLight.shadow.normalBias = 0.02;
    christmasLight.shadow.radius = 1;
    christmasLight.visible = false; // hidden by default, shown in night mode
    scene.add( christmasLight );

    // Create bright street spotlight for night mode (like a street lamp)
    // color, intensity, distance, angle, penumbra, decay
    streetLight = new THREE.SpotLight(0xccddff, 18, 200, Math.PI / 6, 0.4, 2);
    streetLight.position.set(12, 20, -8);
    // aim the spotlight down toward the ground near the tree
    streetLight.target.position.set(12, 0, -8);
    streetLight.castShadow = true;
    streetLight.shadow.mapSize.width = 2048;
    streetLight.shadow.mapSize.height = 2048;
    streetLight.shadow.camera.near = 0.5;
    streetLight.shadow.camera.far = 300;
    // stronger spotlight needs slightly different bias/normalBias to avoid stripes
    streetLight.shadow.bias = -0.0006;
    streetLight.shadow.normalBias = 0.04;
    streetLight.shadow.radius = 3;
    streetLight.visible = false; // hidden by default, shown in night mode
    scene.add(streetLight);
    scene.add(streetLight.target);



}






function createPlane(){
    const texture = new THREE.TextureLoader().load( "textures/msnow.jpg" );
    const bumpTexture = new THREE.TextureLoader().load('./textures/msnow_bump.jpg');
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 16;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(5,5);

    // const planeGeometry = new THREE.PlaneGeometry(50,50);
    // create hills
    let planeGeometry = new THREE.PlaneGeometry(50, 50, 15, 15);
    let pointPos = planeGeometry.getAttribute("position").array;
    for ( let i = 1, l = pointPos.length / 3; i < l; i ++ ) {
        pointPos[i*3-1] = Math.random();
    }
    planeGeometry.getAttribute("position").needsUpdate = true;

    const planeMaterial = new THREE.MeshStandardMaterial({map: texture});
    const plane = new THREE.Mesh(planeGeometry,planeMaterial);
    plane.rotation.x = -0.5*Math.PI;
    plane.position.x = 0;
    plane.position.y = -0.5;
    plane.position.z = 0;
    plane.castShadow = true;
    plane.receiveShadow = true;
    plane.name = 'Plane';
    scene.add(plane);
}








function createTexturedCircle() {
    const radius = 1;
    const thickness = 8;
    const texturePath = './textures/msnow.jpg';
    const bumpPath = './textures/msnow_bump.jpg';

    const loader = new THREE.TextureLoader();
    const colorTexture = loader.load(texturePath);
    const bumpTexture = loader.load(bumpPath);

    // Use single-sided material and polygonOffset to avoid z-fighting
    const material = new THREE.MeshStandardMaterial({
        map: colorTexture,
        bumpMap: bumpTexture,
        bumpScale: 4,
        side: THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1
    });


    // Create a unit box and scale it by panelParams so GUI can control sizes
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.Mesh(geometry, material);

    // apply initial params
    mesh.scale.set(10, 0.2, 10);
    // place so bottom sits on ground
    mesh.position.set(0, 0.5 / 2, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    mesh.name = 'TexturedPanel';
    texturedPanel = mesh;

    scene.add(mesh);

    // (GUI controls for panel size removed — panel has fixed initial size)

    return mesh;
}




function findParentByName(object, name) {
    let obj = object;
    while (obj) {
        if (obj.name === name) return obj;
        obj = obj.parent;
    }
    return null;
}


class TreeGenerator{
    numOfTrees = 0;

    constructor(){}

showObjectsInfo(){
    // this.numOfTrees = scene.children.length;
        console.log(scene.children);
    }
    createTree(posx, posz, scale){
        let tree = new THREE.Group();
        const loader = new GLTFLoader();

        // Variables for loading 3D model        
        const onLoad = ( gltf, grp) => {
            const model = gltf.scene; // gltf.scene.children[ 0 ]

            model.traverse( function ( child ){
                if ( child instanceof THREE.Mesh ){
                    child.castShadow = true;
                }
            });
            grp.add( model );
        };
        const onProgress = () => {};
        const onError = ( errorMessage ) => { console.log( errorMessage ); };

        loader.load( './models/m_tree/scene.gltf', gltf => onLoad( gltf, tree ), onProgress, onError );
        tree.position.set(posx, 0.1, posz);
        tree.scale.set(scale, scale, scale); // Используем переданный scale

        this.numOfTrees++;
        tree.name = "Tree-" + this.numOfTrees;
        scene.add(tree);
}

    addTree(){
        let treePosX = -20 + Math.round((Math.random() * 40));
        let treePosZ = -17.5 + Math.round((Math.random() * 35)); 
        let treeSize = Math.ceil((Math.random() * 0.1));
        if (this.numOfTrees > 0){
            let tree = scene.getObjectByName("Tree-1").clone();
            tree.position.set(treePosX, 0.1, treePosZ);
            tree.scale.set(treeSize, treeSize, treeSize);

                this.numOfTrees++;
            tree.name = "Tree-" + this.numOfTrees;
            scene.add(tree);
        } else {
            this.createTree(treePosX, treePosZ, treeSize);
        }
    }
    removeLastTree() {
        if (this.numOfTrees > 0){
            let lastTree = scene.getObjectByName("Tree-" + this.numOfTrees);
            scene.remove(lastTree);
            this.numOfTrees--;
        }
    }
}

// Function to create a Christmas tree at the center
function createChristmasTree() {
    const loader = new GLTFLoader();
    loader.load('./models/spruce_tree/scene.gltf',
        function (gltf) {
            const model = gltf.scene;

            model.scale.set(15, 10, 15);
            model.position.set(0, 0, 0);

            model.traverse(child => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });

            model.name = "NewTree";
            scene.add(model);
        },
        function (xhr) {
            console.log((xhr.loaded / xhr.total * 100) + '% loaded new tree');
        },
        function (error) {
            console.error(error);
        }
    );
}


function createLamp() {
    const path = './models/streetlight/scene.gltf';
    console.log('createLamp: attempting to load', path);

    // visible placeholder so you can see where the lamp should appear
    const placeholderName = 'NewLampPlaceholder';
    // remove existing placeholder if any
    const oldPh = scene.getObjectByName(placeholderName);
    if (oldPh) scene.remove(oldPh);
    const phGeom = new THREE.BoxGeometry(0.5, 3, 0.5);
    const phMat = new THREE.MeshStandardMaterial({ color: 0x666666, metalness: 0.3, roughness: 0.6 });
    const placeholder = new THREE.Mesh(phGeom, phMat);
    placeholder.name = placeholderName;
    // default placeholder position (on ground)
    placeholder.position.set(5, 1.5, 0);
    placeholder.castShadow = true;
    placeholder.receiveShadow = true;
    scene.add(placeholder);

    const loader = new GLTFLoader();
    loader.load(
        path,
        function (gltf) {
            console.log('createLamp: model loaded successfully');
            const model = gltf.scene;

            // safer default: uniform scale (tweak if necessary)
            model.scale.set(1.7, 1.7, 1.7);
            // place model so its base sits near the placeholder
            model.position.set(5, -0.5, 13);

            model.traverse(child => {
               if (child.isMesh) {
                   child.castShadow = true;
                   child.receiveShadow = true;
               }
            });

            model.name = "NewLamp";
            scene.add(model);
            // remove placeholder now that real model exists
            try { scene.remove(placeholder); } catch (e) {}
        },
        function (xhr) {
            if (xhr && xhr.total) console.log('createLamp: loading', ((xhr.loaded / xhr.total) * 100).toFixed(1), '%');
        },
        function (error) {
            console.error('createLamp: error loading model', error);
            // keep placeholder so user can see intended position
        }
    );
}





function createSleepFoxImproved() {
    const loader = new GLTFLoader();
    const foxGroup = new THREE.Group(); // создаём отдельную группу для лисы

    loader.load(
        './models/fox_stable/scene.gltf', // путь к модели
        function (gltf) {
            const model = gltf.scene;

            // Проходим по всем мешам, чтобы включить тени
            model.traverse(child => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });

            // Добавляем модель в группу
            foxGroup.add(model);

            // Настраиваем позицию и масштаб
            foxGroup.position.set(15, 1.3, 5); // немного приподняли над землёй
            foxGroup.scale.set(1.7, 1.7, 1.7); // подбираем удобный размер
            foxGroup.rotation.y = Math.PI / 2;
            foxGroup.name = "SleepFox";

            // Добавляем в сцену
            scene.add(foxGroup);

            console.log("SleepFox loaded successfully!");
        },
        function (xhr) {
            console.log(`SleepFox loading: ${(xhr.loaded / xhr.total * 100).toFixed(2)}%`);
        },
        function (error) {
            console.error("Error loading SleepFox model:", error);
        }
    );
}


// Function to create a cube with bump mapping
function createTexturedCube() {
    const textureLoader = new THREE.TextureLoader();

    // Загружаем две текстуры — обычную и bump
    const colorTexture = textureLoader.load('./textures/wood.png');
    const bumpTexture = textureLoader.load('./textures/wood_bump.png');

    // Настраиваем материал
    const cubeMaterial = new THREE.MeshStandardMaterial({
        map: colorTexture,
        bumpMap: bumpTexture,
        bumpScale: 4,   // сила рельефа (можешь увеличить до 1.0)
    });

    // Используем геометрию 1x1x1 и масштабируем по параметрам — так удобно менять размер в GUI
    const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);

    // Меш (объект)
    const cube = new THREE.Mesh(cubeGeometry, cubeMaterial);
    // применяем текущие параметры размера
    cube.scale.set(cubeParams.width, cubeParams.height, cubeParams.depth);
    cube.position.set(2.5, 0.1, -0.8); // поднимаем куб над землей
    cube.castShadow = true;
    cube.receiveShadow = true;

    cube.name = "BumpCube";

    // сохраняем ссылку для управления из GUI
    bumpCube = cube;

    scene.add(cube);


}


// Function to create an ornament at specified position
function createOrnament(x, y, z, radius = 0.01, permanent = false) {
    const color = new THREE.Color(Math.random(), Math.random(), Math.random());
    const geometry = new THREE.SphereGeometry(radius, 16, 16);
    const material = new THREE.MeshStandardMaterial({ 
        color: color, 
        emissive: color, 
        emissiveIntensity: 1, 
        metalness: 0.5, 
        roughness: 0.3 
    });
    const sphere = new THREE.Mesh(geometry, material);

    sphere.position.set(x, y, z);
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    sphere.name = "Ornament";
    // mark if this ornament should survive clearAllOrnaments()
    sphere.userData.permanent = !!permanent;

    // Делаем мини-свет внутри шара
    const light = new THREE.PointLight(color, 20, 1); // цвет, интенсивность, радиус
    light.position.set(0, 0, 0);
    sphere.add(light);

    scene.add(sphere);
    ornaments.push(sphere);

    const glowMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.5
    });
    const glow = new THREE.Mesh(new THREE.SphereGeometry(radius*1.3, 32, 32), glowMaterial);
    sphere.add(glow);

    return sphere;
}


// Function to randomize colors of all ornaments
function randomizeOrnaments() {
    ornaments.forEach(sphere => {
        const color = new THREE.Color(Math.random(), Math.random(), Math.random());
        sphere.material.color.set(color);
        sphere.material.emissive.set(color);
    });
}



function createFoxSilly(){
    const loader = new GLTFLoader();
    loader.load('./models/fox_silly/scene.gltf',
        function (gltf) {
            const model = gltf.scene;
            model.traverse(child => {
                if (child.isMesh) child.castShadow = true;
            });
            model.scale.set(2, 2, 2);

            const animation = gltf.animations[0];
            const mixer = new THREE.AnimationMixer(model);
            mixers.push(mixer);
            mixerRefs.FoxSilly = mixer; // сохраняем прямую ссылку
            const action = mixer.clipAction(animation);
            action.setDuration(10);
            action.play();

            foxsilly.add(model);
            foxsilly.name = "FoxSilly";
            
            // Добавляем hitbox для кликов
            const hitboxGeom = new THREE.BoxGeometry(3, 3, 3);
            const hitboxMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
            const hitbox = new THREE.Mesh(hitboxGeom, hitboxMat);
            hitbox.name = "FoxSillyHitbox";
            hitbox.userData.modelName = "FoxSilly";
            foxsilly.add(hitbox);
            clickableObjects.FoxSilly.hitbox = hitbox;
        },
        xhr => console.log((xhr.loaded / xhr.total * 100) + '% loaded fox silly'),
        errorMessage => console.log(errorMessage)
    );
    foxsilly.position.set(-11, 0.7, 18);
    scene.add(foxsilly);
}







function crateNoot() {
    const loader = new GLTFLoader();
    const nootGroup = new THREE.Group();

    loader.load(
        './models/noot/scene.gltf', // путь к твоей модели
        function (gltf) {
            const model = gltf.scene;

            model.traverse(child => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });

            nootGroup.add(model);

            // Анимация (берем первую анимацию из файла)
            if (gltf.animations.length > 0) {
                const mixer = new THREE.AnimationMixer(model);
                mixers.push(mixer);
                mixerRefs.Noot = mixer; // сохраняем прямую ссылку на миксер
                const action = mixer.clipAction(gltf.animations[0]);
                action.setDuration(2.5); // длительность анимации в секундах, при необходимости меняешь
                action.play();
            }

            // Позиция, масштаб и поворот
            nootGroup.position.set(3, 0.4, 3); // настрой под сцену
            nootGroup.scale.set(2, 2, 2);
            nootGroup.rotation.y = Math.PI / 1;
            nootGroup.name = "Noot";

            scene.add(nootGroup);
            console.log("Noot model loaded successfully!");
            
            // Добавляем hitbox для кликов
            const hitboxGeom = new THREE.BoxGeometry(1, 1, 1);
            const hitboxMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
            const hitbox = new THREE.Mesh(hitboxGeom, hitboxMat);
            hitbox.name = "NootHitbox";
            hitbox.userData.modelName = "Noot";
            nootGroup.add(hitbox);
            clickableObjects.Noot.hitbox = hitbox;
        },
        function (xhr) {
            console.log(`Noot loading: ${(xhr.loaded / xhr.total * 100).toFixed(2)}%`);
        },
        function (error) {
            console.error("Error loading Noot model:", error);
        }
    );
}





function createSpike(rotatePrec, heightPrec){
    const spline = new THREE.SplineCurve ([
        new THREE.Vector2( 1.3, -1),
        new THREE.Vector2( 0.8, 1),
        new THREE.Vector2( 2, 2),
        new THREE.Vector2( 0.5, 3),
        new THREE.Vector2( 1, 1),
        new THREE.Vector2( 1, 2),
        new THREE.Vector2( 0, 10)
    ]);
    const vertices = spline.getPoints( heightPrec );

    const latheGeom = new THREE.LatheGeometry(vertices, rotatePrec);
    //const latheGeom = new THREE.LatheGeometry(vertices, rotatePrec, 0, Math.PI);

    const materials = [
        new THREE.MeshLambertMaterial( { color: 0xb80404, side:THREE.DoubleSide} ),
        new THREE.MeshBasicMaterial( { color: 0x000000, wireframe: true } )
    ];

    let mesh = createMultiMaterialObject(latheGeom,materials);
    mesh.children.forEach(function(e) {
        e.castShadow=true;
        // e.geometry.computeFaceNormals();
    });

    return mesh;
}





function createflake(posX, posZ){
    const texture = new THREE.TextureLoader().load( "textures/flake.png" );
    texture.colorSpace = THREE.SRGBColorSpace;
    let planeGeometry = new THREE.PlaneGeometry(1, 1);
    const planeMaterial = new THREE.MeshStandardMaterial({map: texture, transparent:true, side:THREE.DoubleSide});
    let flake = new THREE.Mesh(planeGeometry,planeMaterial);
    flake.position.set(posX, 5.0, posZ);
    flake.receiveShadow = true;
    flake.name = "flake";
    scene.add(flake);
}

function toggleNightMode(enabled) {
    isNightMode = enabled;
    
    if (isNightMode) {
        // Ночной режим - темная сцена
        scene.background = new THREE.Color(0x1a1a2e); // темно-синий
        
        // Отключаем основной прожектор
        if (spotLight) spotLight.visible = false;
        
        // Включаем свет у ёлки
        if (christmasLight) christmasLight.visible = true;
        
        // Включаем яркий уличный фонарь
        if (streetLight) streetLight.visible = true;
        
        // Уменьшаем окружающий свет
        if (ambientLight) ambientLight.intensity = 0.05;
        
        // Темный туман
        scene.fog.color = new THREE.Color(0x0f0f1e); // очень темный
        
        console.log('Night mode ON');
    } else {
        // Дневной режим - светлая сцена
        scene.background = new THREE.Color(0xffffff); // белый
        
        // Включаем основной прожектор
        if (spotLight) spotLight.visible = true;
        
        // Отключаем свет у ёлки
        if (christmasLight) christmasLight.visible = false;
        
        // Отключаем уличный фонарь
        if (streetLight) streetLight.visible = false;
        
        // Восстанавливаем окружающий свет
        if (ambientLight) ambientLight.intensity = 0.2;
        
        // Светлый туман
        scene.fog.color = new THREE.Color(0xffffff); // белый
        
        console.log('Night mode OFF');
    }
}

function createSound(){
    listener = new THREE.AudioListener();
    camera.add( listener );

    // create a global audio source
    sound = new THREE.Audio( listener );
    // load a sound and set it as the Audio object's buffer
    audioLoader = new THREE.AudioLoader();
    // https://www.youtube.com/watch?v=5JDpV6sXfuk
    audioLoader.load( 'sounds/wet_hands.mp3', function( buffer ) {
        sound.setBuffer( buffer );
        sound.setLoop( true );
        sound.setVolume( 0.3 );
        //sound.play();
    });

    // sound control
    let sb = gui.add( controlBoxParams, 'soundon').name('Sound On/Off');
    sb.listen();
    sb.onChange( function ( value ) {
        if(value == true)sound.play();
        else sound.stop();
    });
    
    // night mode control
    let nb = gui.add( controlBoxParams, 'nightMode').name('Night Mode');
    nb.listen();
    nb.onChange( function ( value ) {
        toggleNightMode( value );
    });
    // christmasLight intensity control (slider)
    controlBoxParams.christmasIntensity = (christmasLight ? christmasLight.intensity : 60);
    let cl = gui.add(controlBoxParams, 'christmasIntensity', 0, 200).name('Tree Light Intensity');
    cl.listen();
    cl.onChange(function(v){ if (christmasLight) christmasLight.intensity = v; });
}// Renderer object and features
function createRenderer(){
    renderer = new THREE.WebGLRenderer( { antialias: true } );
    renderer.setSize(mainContainer.clientWidth, mainContainer.clientHeight);
    renderer.setPixelRatio( window.devicePixelRatio );
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; //THREE.BasicShadowMap | THREE.PCFShadowMap | THREE.PCFSoftShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mainContainer.appendChild( renderer.domElement );
}

// Animations
function update(){
    // foxsilly animation
    timer.update();
    const delta = timer.getDelta();
    for ( const mixer of mixers ) {
        mixer.update( delta );
    }
    // orbiting animated model - УДАЛЕНО

    // spike rotate
    TWEEN.update();
    TWEEN.update();

    // УДАЛЕНА ЛОГИКА ВРАЩЕНИЯ:
    // const orbitModel = scene.getObjectByName("OrbitModel");
    // if (orbitModel) {
    //     orbitAngle += 0.01; // скорость вращения
    //     const radius = 6;
    // 
    //     orbitModel.position.x = Math.cos(orbitAngle) * radius;
    //     orbitModel.position.z = Math.sin(orbitAngle) * radius;
    // 
    //     // (опционально) поворачиваем модель по направлению движения
    //     orbitModel.rotation.y = -orbitAngle + Math.PI / 2;
    // }
}

function init(){
    THREE.ColorManagement.enabled = true;
    createScene()
    createStats();
    createPerspectiveCamera();
    createControls();
    createLights();    // Create meshes and other visible objects:
    createPlane();
    
    // --- 🌳 Создание 12 статичных деревьев 🌳 ---
    // Фиксированные позиции для 12 деревьев (x, z, scale)
    const staticTreePositions = [
        [ -15, -10, 1.5 ], [ -12, -15, 2.0 ], [ -8, -18, 1.0 ],
        [ 10, -15, 1.8 ], [ 14, -10, 1.2 ], [ 18, -5, 2.5 ],
        [ -18, 5, 1.7 ], [ -14, 12, 2.2 ], [ -10, 16, 1.3 ],
        [ 5, 18, 1.9 ], [ 12, 14, 1.1 ],  // 12-е дерево
    ];

// Создание 10 украшений на елке (постоянные — не удаляются кнопкой Clear Ornaments)
createOrnament(-1.8, 2, 1.8, 0.2, true); // 1 шарик
createOrnament(0, 2.5, -3.2, 0.2, true); // 2 шарик
createOrnament(1.5, 4.2, -0.7, 0.2, true); // 3 шарик
createOrnament(-2, 3.8, -0.6, 0.2, true); // 4 шарик
createOrnament(-0.2, 4.2, 1.5, 0.2, true);  // 5 шарик 
createOrnament(1.8, 3.5, -2.8, 0.2, true); // 6 шарик 
createOrnament(1.5, 6, -0.7, 0.2, true); // 7 шарик 
createOrnament(-1.5, 6.8, -0.7, 0.2, true); // 8 шарик 
createOrnament(0.5, 7.8, 0, 0.2, true); // 9 шарик 
createOrnament(-0.2, 5.7, -2.4, 0.2, true); // 10 шарик 


    ctrl = new TreeGenerator();
    // Создаем все 12 деревьев с фиксированными координатами
    for (const [x, z, scale] of staticTreePositions) {
        ctrl.createTree(x, z, scale);
    }
    
    // add buttons for adding/removing trees
    // gui.add(ctrl, 'numOfTrees').name("Number of trees").listen(); // Скрыто
    // gui.add(ctrl, 'addTree').name("Add tree"); // Скрыто
    // gui.add(ctrl, 'removeLastTree').name("Remove tree"); // Скрыто
    // gui.add(ctrl, 'showObjectsInfo').name("Show info"); // removed per user request
    gui.add({ randomizeOrnaments }, 'randomizeOrnaments').name("Randomize Colors"); // Кнопка для рандомизации цветов
    gui.add({ clearOrnaments: clearAllOrnaments }, 'clearOrnaments').name("Clear Ornaments"); // Clear ornaments button

    // Function to randomize ornament colors
    // Create foxsilly
    createFoxSilly();
    crateNoot();
    
    createChristmasTree(); 

    createSleepFoxImproved();

    createTexturedCube();

    // createAnimatedModel(); - УДАЛЕНО

    createTexturedCircle();

    createLamp();



    
    let spike = createSpike(12, 20);
    spike.position.set(-0.23, 10.2, -0.68);
    spike.scale.set(0.3, 0.3, 0.3);
    spike.name = "Vase";
    scene.add(spike);
    
    // Добавляем hitbox для Vase
    const vaseHitboxGeom = new THREE.CylinderGeometry(1.5, 1.5, 3, 12);
    const vaseHitboxMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
    const vaseHitbox = new THREE.Mesh(vaseHitboxGeom, vaseHitboxMat);
    vaseHitbox.name = 'VaseHitbox';
    vaseHitbox.userData.modelName = 'Vase';
    vaseHitbox.position.copy(spike.position);
    vaseHitbox.scale.set(1.2, 1.2, 1.2);
    scene.add(vaseHitbox);
    
    let rot = {y: 0};
    let tween = new TWEEN.Tween(rot).to({y:3.14}, 20000);
    tween.easing(TWEEN.Easing.Linear.None);
    tween.onUpdate(() => {
        spike.rotation.y = rot.y;
    });
    tween.repeat(Infinity);
    tween.start();    // Add fog
    const fogcolor = 0xffffff; // white
    const fognear = 10;
    const fogfar = 65;
    const fogdensity = 0.03; 
    scene.fog = new THREE.Fog(fogcolor, fognear, fogfar); // adds linear fog
    // scene.fog = new THREE.FogExp2(fogcolor, fogdensity); // adds exponential fog
    
    let flakePosX = 0, flakePosZ = 0;
    for(let i=0; i<20; i++){
        flakePosX = -20 + Math.round((Math.random() * 40));
        flakePosZ = -17.5 + Math.round((Math.random() * 35));
        createflake(flakePosX, flakePosZ);
    }
    let fall = {y: 10}; 
    let tween2 = new TWEEN.Tween(fall).to({y: -10}, 20000);
    tween2.easing(TWEEN.Easing.Linear.None);
    let t = 0;
    tween2.onUpdate(() => {
    scene.traverse(function(e) {
            if (e.name == "flake" ) { 
                t++;
                e.position.y = fall.y + t*0.5;
                e.rotation.x += 0.001 * t;
                e.rotation.y += 0.001 * t;
                e.rotation.z += 0.001 * t;
            } else{
                t=0;
    }
        });
    });
    tween2.repeat(Infinity);
    tween2.start();

    createSound();

    createRenderer();

    renderer.setAnimationLoop( () => {
        update();
        stats.begin();
        renderer.render( scene, camera );
        stats.end();
    });
}

init();

window.addEventListener('resize', e => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize( window.innerWidth, window.innerHeight );
});

// Get mouse coordinates for raycaster
mainContainer.addEventListener('mousemove', e => {
    mouse.x = 2 * ( e.clientX / window.innerWidth ) - 1;
    mouse.y = 1 - 2 * ( e.clientY / window.innerHeight );
});

// Selection + ornament placement helpers
let lastSelected = null;

function clearHighlight() {
    if (!lastSelected) return;
    if (lastSelected.userData._highlightedMeshes) {
        lastSelected.userData._highlightedMeshes.forEach(entry => {
            if (entry.mesh.material && entry.original) {
                entry.mesh.material.emissive.copy(entry.original);
            }
        });
        lastSelected.userData._highlightedMeshes = null;
    }
    const info = document.getElementById('infoPanel');
    if (info) info.style.display = 'none';
    lastSelected = null;
}

function highlightObject(root) {
    clearHighlight();
    if (!root) return;
    const highlighted = [];
    root.traverse(node => {
        if (node.isMesh && node.material && node.material.emissive !== undefined) {
            const orig = node.material.emissive.clone ? node.material.emissive.clone() : new THREE.Color(0x000000);
            // store original and set emissive to highlight
            highlighted.push({ mesh: node, original: orig });
            node.material.emissive.set(0x444400);
        }
    });
    root.userData._highlightedMeshes = highlighted;
    lastSelected = root;
    updateInfoPanel(root);
}

function createInfoPanel() {
    let div = document.getElementById('infoPanel');
    if (div) return div;
    div = document.createElement('div');
    div.id = 'infoPanel';
    div.style.position = 'absolute';
    div.style.right = '12px';
    div.style.top = '12px';
    div.style.padding = '8px 10px';
    div.style.background = 'rgba(0,0,0,0.6)';
    div.style.color = '#fff';
    div.style.fontFamily = 'sans-serif';
    div.style.fontSize = '13px';
    div.style.borderRadius = '4px';
    div.style.display = 'none';
    document.body.appendChild(div);
    return div;
}

function isAncestor(ancestor, obj) {
    if (!ancestor || !obj) return false;
    let p = obj;
    while (p) {
        if (p === ancestor) return true;
        p = p.parent;
    }
    return false;
}

function updateInfoPanel(obj) {
    const panel = createInfoPanel();
    if (!obj) { panel.style.display = 'none'; return; }
    const pos = new THREE.Vector3();
    obj.getWorldPosition(pos);
    panel.innerHTML = `<b>${obj.name || obj.type}</b><br/>x: ${pos.x.toFixed(2)} y: ${pos.y.toFixed(2)} z: ${pos.z.toFixed(2)}`;
    panel.style.display = 'block';
}

function placeOrnamentOnTree(intersection) {
    if (!intersection) return;
    // find ancestor group whose name is 'NewTree' (central Christmas tree only)
    let parent = intersection.object;
    while (parent && parent.name !== 'NewTree') parent = parent.parent;
    if (!parent) return;

    // create ornament mesh
    const color = new THREE.Color(Math.random(), Math.random(), Math.random());
    // tiny ornament for Christmas tree clicks
    const geom = new THREE.SphereGeometry(0.015, 12, 12);
    const mat = new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.4 });
    const ornament = new THREE.Mesh(geom, mat);
    ornament.castShadow = true;
    ornament.receiveShadow = true;
    ornament.name = 'Ornament';

    // world point -> local parent space
    const pointWorld = intersection.point.clone();
    parent.worldToLocal(pointWorld);

    // compute normal in world and convert to parent's local direction
    const normalWorld = intersection.face.normal.clone().transformDirection(intersection.object.matrixWorld);
    const normalLocal = normalWorld.clone();
    // approximate: transformDirection by inverse of parent's world matrix
    const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
    normalLocal.applyMatrix4(inv).normalize();

    ornament.position.copy(pointWorld).add(normalLocal.multiplyScalar(0.06));
    parent.add(ornament);
    ornaments.push(ornament);

    // small pop animation
    ornament.scale.set(0.001,0.001,0.001);
    new TWEEN.Tween(ornament.scale).to({x:1, y:1, z:1}, 400).easing(TWEEN.Easing.Elastic.Out).start();
    // add small subtle glow
    const glowMaterial = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.35 });
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.015 * 1.4, 16, 16), glowMaterial);
    ornament.add(glow);
}

// Remove all ornaments (safe dispose)
function clearAllOrnaments() {
    // Remove only non-permanent ornaments. Permanent ones (userData.permanent === true)
    // are left in the scene and in the `ornaments` array.
    for (let i = ornaments.length - 1; i >= 0; i--) {
        const o = ornaments[i];
        if (o && o.userData && o.userData.permanent) {
            continue; // skip permanent ornament
        }
        if (o && o.parent) o.parent.remove(o);
        // dispose geometry and material
        try { if (o && o.geometry) o.geometry.dispose(); } catch (e) {}
        try { if (o && o.material) {
            if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material.dispose();
        } } catch (e) {}
        // remove from array
        ornaments.splice(i, 1);
    }
    clearHighlight();
}

// main mousedown handler — prioritize hitboxes, then tree placement, then selection
mainContainer.addEventListener('mousedown', e => {
    e.preventDefault();
    raycaster.setFromCamera(mouse, camera);

    // 1) hitboxes (existing behavior)
    const hitboxes = [
        clickableObjects.FoxSilly.hitbox,
        clickableObjects.Noot.hitbox,
        scene.getObjectByName('VaseHitbox')
    ].filter(h => h !== null);
    const hitIntersects = raycaster.intersectObjects(hitboxes, false);
    if (hitIntersects.length > 0) {
        const hitbox = hitIntersects[0].object;
        const modelName = hitbox.userData.modelName;
        if (modelName === "FoxSilly" && mixerRefs.FoxSilly) {
            clickableObjects.FoxSilly.paused = !clickableObjects.FoxSilly.paused;
            mixerRefs.FoxSilly.timeScale = clickableObjects.FoxSilly.paused ? 0 : 1;
        } else if (modelName === "Noot" && mixerRefs.Noot) {
            clickableObjects.Noot.paused = !clickableObjects.Noot.paused;
            mixerRefs.Noot.timeScale = clickableObjects.Noot.paused ? 0 : 1;
        } else if (modelName === "Vase") {
            const vase = scene.getObjectByName('Vase');
            if (vase) {
                vase.children.forEach(child => {
                    if (child.material) child.material.color.set(Math.random() * 0xffffff);
                });
            }
        }
        return; // stop further processing
    }

    // 2) full-scene intersects
    const intersectsAll = raycaster.intersectObjects(scene.children, true);
    if (intersectsAll.length > 0) {
        const first = intersectsAll[0];
        // if clicked on the central Christmas tree (NewTree), place ornament
        let p = first.object;
        let isChristmasTree = false;
        while (p) { if (p.name === 'NewTree') { isChristmasTree = true; break; } p = p.parent; }
        if (isChristmasTree) {
            placeOrnamentOnTree(first);
            return;
        }

        // 3) otherwise treat as selection: highlight and show info
        // find top-level selectable parent (avoid hitboxes, flake, ornaments)
        let sel = first.object;
        while (sel && sel !== scene && (sel.name === '' || sel.name === 'Ornament' || sel.name === 'flake' || sel.name.endsWith('Hitbox'))) {
            sel = sel.parent;
        }
        if (sel && sel !== scene) {
            // toggle: if clicking the already-selected object or any child/parent of it, clear selection
            if (lastSelected && (lastSelected === sel || isAncestor(lastSelected, sel) || isAncestor(sel, lastSelected))) {
                clearHighlight();
                return;
            }
            highlightObject(sel);
            return;
        }
    }

    // nothing hit — clear selection
    clearHighlight();
});

function createClearButton() {
    let btn = document.getElementById('clearSelectionBtn');
    if (btn) return btn;
    btn = document.createElement('button');
    btn.id = 'clearSelectionBtn';
    btn.textContent = 'Clear selection';
    btn.style.position = 'absolute';
    btn.style.left = '12px';
    btn.style.top = '12px';
    btn.style.padding = '6px 8px';
    btn.style.background = 'rgba(0,0,0,0.6)';
    btn.style.color = '#fff';
    btn.style.border = 'none';
    btn.style.borderRadius = '4px';
    btn.style.cursor = 'pointer';
    btn.style.zIndex = '9999';
    btn.addEventListener('click', () => { clearHighlight(); });
    document.body.appendChild(btn);
    return btn;
}  

window.addEventListener('keydown', e => {
    if (e.key === 'Escape' || e.key === 'Esc') {
        clearHighlight();
    }
});

// create button and ensure selection is cleared on script load
try { createClearButton(); } catch (err) {}
try { clearHighlight(); } catch (err) {}