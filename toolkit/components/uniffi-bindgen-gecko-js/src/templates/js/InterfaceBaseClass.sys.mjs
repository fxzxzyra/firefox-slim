{{ interface_base_class.js_docstring }}
export class {{ interface_base_class.name }} {
    {%- for meth in interface_base_class.methods %}
    {%- let callable = meth.callable %}
{% if let Some(flag) = callable.cpp_ifdef %}
#ifdef {{ flag }}
{% endif %}
    {{ meth.js_docstring|indent(4) }}
    {% if callable.is_js_async %}async {% endif %}{{ callable.name }}({% filter indent(8) %}{% include "js/CallableArgs.sys.mjs" %}{% endfilter %}) {
      throw Error("{{ callable.name }} not implemented");
    }
{% if callable.cpp_ifdef.is_some() %}
#endif
{% endif %}
    {%- endfor %}

}
