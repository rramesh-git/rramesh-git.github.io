// Custom Script
// Developed by: Samson.Onna
var customScripts = {
    profile: function () {
        // portfolio
        if ($('.isotopeWrapper').length) {
            // one grid per section (portfolio, hobbies); scope filters to their own grid
            $('.isotopeWrapper').each(function () {
                var $c = $(this);
                var cols = parseInt($c.data('cols') || $c.attr('id') || '3', 10) || 3;
                $c.isotope({
                    itemSelector: '.isotopeItem',
                    resizable: false, // disable normal resizing
                    masonry: {
                        columnWidth: $c.width() / cols
                    }
                });
            });
            $("a[href='#top']").click(function () {
                $("html, body").animate({ scrollTop: 0 }, "slow");
                return false;
            });
            $('.navbar-inverse').on('click', 'li a', function () {
                $('.navbar-inverse .in').addClass('collapse').removeClass('in').css('height', '1px');
            });
            $('nav li a[data-filter]').click(function () {
                var $a = $(this);
                $a.closest('nav').find('a').removeClass('current');
                $a.addClass('current');
                var $grid = $a.closest('section').find('.isotopeWrapper');
                $grid.isotope({
                    filter: $a.attr('data-filter'),
                    animationOptions: {
                        duration: 1000,
                        easing: 'easeOutQuart',
                        queue: false
                    }
                });
                return false;
            });
            $(window).smartresize(function () {
                // update columnWidth to a percentage of container width
                $('.isotopeWrapper').each(function () {
                    var $c = $(this);
                    var cols = parseInt($c.data('cols') || $c.attr('id') || '3', 10) || 3;
                    $c.isotope({ masonry: { columnWidth: $c.width() / cols } });
                });
            });
        }
    },
    fancybox: function () {
        // fancybox
        $(".fancybox").fancybox();
    },
    onePageNav: function () {

        		if($('#main-nav ul li:first-child').hasClass('active')){
					$('#main-nav').css('background','none');
		}
        $('#mainNav').onePageNav({        
            currentClass: 'active',
            changeHash: false,
            scrollSpeed: 950,
            scrollThreshold: 0.2,
            filter: '',
            easing: 'swing',
            begin: function () {
                //I get fired when the animation is starting
				
            },
            end: function () {
                //I get fired when the animation is ending
				if(!$('#main-nav ul li:first-child').hasClass('active')){
					$('.header').addClass('addBg');					
				}else{
						$('.header').removeClass('addBg');
				}
				
            },
            scrollChange: function ($currentListItem) {
                //I get fired when you enter a section and I pass the list item of the section
				if(!$('#main-nav ul li:first-child').hasClass('active')){
					$('.header').addClass('addBg');
				}else{
						$('.header').removeClass('addBg');
				}
            }
        });
    },
    slider: function () {
        $('#da-slider').cslider({
            autoplay: true,
            bgincrement: 0
        });
    },
    owlSlider: function () {
        var owl = $("#owl-demo");
        owl.owlCarousel();
        // Custom Navigation Events
        $(".next").click(function () {
            owl.trigger('owl.next');
        })
        $(".prev").click(function () {
            owl.trigger('owl.prev');
        })
    },
    bannerHeight: function () {
        var bHeight = $(".banner-container").height();
        $('#da-slider').height(bHeight);
        $(window).resize(function () {
            var bHeight = $(".banner-container").height();
            $('#da-slider').height(bHeight);
        });
    },
    init: function () {
        customScripts.onePageNav();
        customScripts.profile();
        customScripts.fancybox();
        customScripts.slider();
        customScripts.owlSlider();
        customScripts.bannerHeight();
    }
}
$('document').ready(function () {
    customScripts.init();
	$('#diagram-id-1').diagram({ 
			size: "190",
			borderWidth: "10",
			bgFill: "#a1a1aa",
			frFill: "#dc2626",
			textSize: 54,
			textColor: '#1a1a1a'
		}); 
		$('#diagram-id-2').diagram({ 
			size: "190",
			borderWidth: "10",
			bgFill: "#a1a1aa",
			frFill: "#dc2626",
			textSize: 54,
			textColor: '#333'
		});

		$('#diagram-id-3').diagram({ 
			size: "190",
			borderWidth: "10",
			bgFill: "#a1a1aa",
			frFill: "#dc2626",
			textSize: 54,
			textColor: '#1a1a1a'
		});
		$(window).load(function() {
			  $('nav li a[data-filter].current').trigger('click');
		});
});